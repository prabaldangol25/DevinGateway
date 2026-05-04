'use strict';

const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');
const logger = require('./logger');

/**
 * SQLite-backed conversation memory with FTS5 full-text search.
 * Drop-in replacement for memory.js — same public API.
 *
 * Hermes feature: instead of just keeping the last N messages, any past
 * conversation can be searched by keyword and injected as context.
 */
class MemorySQLite {
    constructor(memoryDir, config = {}) {
        this.memoryDir = memoryDir;
        this.maxMessages = config.maxMessagesPerConversation || 20;
        this.searchLimit  = config.searchResultsLimit || 6;

        fs.mkdirSync(memoryDir, { recursive: true });

        const dbPath = path.join(memoryDir, 'memory.db');
        this.db = new Database(dbPath);
        this.db.pragma('journal_mode = WAL');  // safe concurrent reads
        this.db.pragma('foreign_keys = ON');
        this._init();

        logger.info(`[Memory] SQLite FTS5 database: ${dbPath}`);
    }

    // ── Schema ───────────────────────────────────────────────
    _init() {
        this.db.exec(`
            CREATE TABLE IF NOT EXISTS conversations (
                id         TEXT    PRIMARY KEY,
                meta       TEXT    NOT NULL DEFAULT '{}',
                created_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000),
                updated_at INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
            );

            CREATE TABLE IF NOT EXISTS messages (
                id              INTEGER PRIMARY KEY AUTOINCREMENT,
                conversation_id TEXT    NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
                role            TEXT    NOT NULL,
                content         TEXT    NOT NULL,
                ts              INTEGER NOT NULL DEFAULT (unixepoch() * 1000)
            );

            CREATE INDEX IF NOT EXISTS idx_msg_conv_ts ON messages(conversation_id, ts);

            -- FTS5 virtual table (porter stemmer for English)
            CREATE VIRTUAL TABLE IF NOT EXISTS messages_fts USING fts5(
                content,
                conversation_id UNINDEXED,
                role            UNINDEXED,
                content='messages',
                content_rowid='id',
                tokenize='porter ascii'
            );

            -- Keep FTS in sync
            CREATE TRIGGER IF NOT EXISTS fts_ai AFTER INSERT ON messages BEGIN
                INSERT INTO messages_fts(rowid, content, conversation_id, role)
                VALUES (new.id, new.content, new.conversation_id, new.role);
            END;
            CREATE TRIGGER IF NOT EXISTS fts_ad AFTER DELETE ON messages BEGIN
                INSERT INTO messages_fts(messages_fts, rowid, content, conversation_id, role)
                VALUES ('delete', old.id, old.content, old.conversation_id, old.role);
            END;
            CREATE TRIGGER IF NOT EXISTS fts_au AFTER UPDATE ON messages BEGIN
                INSERT INTO messages_fts(messages_fts, rowid, content, conversation_id, role)
                VALUES ('delete', old.id, old.content, old.conversation_id, old.role);
                INSERT INTO messages_fts(rowid, content, conversation_id, role)
                VALUES (new.id, new.content, new.conversation_id, new.role);
            END;
        `);

        // Prepared statements for hot paths
        this._stmts = {
            getConv:    this.db.prepare('SELECT * FROM conversations WHERE id = ?'),
            getMsgs:    this.db.prepare('SELECT role, content, ts FROM messages WHERE conversation_id = ? ORDER BY ts ASC'),
            insertConv: this.db.prepare('INSERT OR IGNORE INTO conversations (id) VALUES (?)'),
            insertMsg:  this.db.prepare('INSERT INTO messages (conversation_id, role, content, ts) VALUES (?, ?, ?, ?)'),
            updateTs:   this.db.prepare('UPDATE conversations SET updated_at = ? WHERE id = ?'),
            countMsgs:  this.db.prepare('SELECT COUNT(*) AS c FROM messages WHERE conversation_id = ?'),
            trimMsgs:   this.db.prepare(`
                DELETE FROM messages WHERE id IN (
                    SELECT id FROM messages WHERE conversation_id = ? ORDER BY ts ASC LIMIT ?
                )
            `),
            setMeta:    this.db.prepare('UPDATE conversations SET meta = ?, updated_at = ? WHERE id = ?'),
            listConvs:  this.db.prepare('SELECT id FROM conversations ORDER BY updated_at DESC'),
            delMsgs:    this.db.prepare('DELETE FROM messages WHERE conversation_id = ?'),
            delConv:    this.db.prepare('DELETE FROM conversations WHERE id = ?'),
        };
    }

    // ── Core API (same as memory.js) ─────────────────────────

    get(conversationId) {
        const conv = this._stmts.getConv.get(conversationId);
        if (!conv) {
            return { id: conversationId, messages: [], meta: {}, createdAt: Date.now(), updatedAt: Date.now() };
        }
        return {
            id:        conv.id,
            messages:  this._stmts.getMsgs.all(conversationId),
            meta:      JSON.parse(conv.meta),
            createdAt: conv.created_at,
            updatedAt: conv.updated_at,
        };
    }

    addMessage(conversationId, role, content) {
        const now = Date.now();
        this._stmts.insertConv.run(conversationId);
        this._stmts.insertMsg.run(conversationId, role, content, now);
        this._stmts.updateTs.run(now, conversationId);

        // Trim oldest messages if over limit
        const { c } = this._stmts.countMsgs.get(conversationId);
        if (c > this.maxMessages) {
            this._stmts.trimMsgs.run(conversationId, c - this.maxMessages);
        }

        return this.get(conversationId);
    }

    setMeta(conversationId, meta) {
        this._stmts.insertConv.run(conversationId);
        const existing = this._stmts.getConv.get(conversationId);
        const merged = { ...(existing ? JSON.parse(existing.meta) : {}), ...meta };
        this._stmts.setMeta.run(JSON.stringify(merged), Date.now(), conversationId);
    }

    list() {
        return this._stmts.listConvs.all().map(r => r.id);
    }

    clear(conversationId) {
        this._stmts.delMsgs.run(conversationId);
        this._stmts.delConv.run(conversationId);
        logger.info(`[Memory] Cleared: ${conversationId}`);
    }

    // ── Hermes feature: FTS search ───────────────────────────

    /**
     * Full-text search across all conversations.
     * Returns relevant snippets that can be injected as context.
     *
     * @param {string} query
     * @param {object} opts  - { conversationId?, excludeId?, limit? }
     * @returns {Array<{conversation_id, role, snippet, ts}>}
     */
    search(query, opts = {}) {
        if (!query || query.trim().length < 2) return [];
        const limit = opts.limit || this.searchLimit;

        // Sanitise query for FTS5: strip punctuation that breaks the parser
        const safeQuery = query.replace(/[^\w\s]/g, ' ').trim();
        if (!safeQuery) return [];

        let sql = `
            SELECT m.conversation_id, m.role, m.ts,
                   snippet(messages_fts, 0, '**', '**', '…', 16) AS snippet
            FROM   messages_fts
            JOIN   messages m ON messages_fts.rowid = m.id
            WHERE  messages_fts MATCH ?
        `;
        const params = [];

        if (opts.excludeId) { sql += ' AND m.conversation_id != ?'; params.push(opts.excludeId); }
        if (opts.conversationId) { sql += ' AND m.conversation_id = ?'; params.push(opts.conversationId); }

        sql += ' ORDER BY rank LIMIT ?';
        params.push(limit);

        try {
            return this.db.prepare(sql).all(safeQuery, ...params);
        } catch (err) {
            logger.warn(`[Memory] FTS search error: ${err.message}`);
            return [];
        }
    }

    close() { this.db.close(); }
}

module.exports = MemorySQLite;
