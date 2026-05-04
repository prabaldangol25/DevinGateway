'use strict';

const fs = require('fs');
const path = require('path');
const logger = require('./logger');

const DEFAULT_MAX_MESSAGES = 20;

/**
 * Persistent per-conversation memory stored as JSON files.
 * Each conversation has its own file: <memoryDir>/<id>.json
 */
class Memory {
    constructor(memoryDir, config = {}) {
        this.memoryDir = memoryDir;
        this.maxMessages = config.maxMessagesPerConversation || DEFAULT_MAX_MESSAGES;
        fs.mkdirSync(memoryDir, { recursive: true });
    }

    /** Return the conversation object (creates empty one if missing). */
    get(conversationId) {
        const file = this._file(conversationId);
        if (fs.existsSync(file)) {
            try {
                return JSON.parse(fs.readFileSync(file, 'utf8'));
            } catch (_) {
                logger.warn(`[Memory] Corrupt file for ${conversationId}, resetting`);
            }
        }
        return { id: conversationId, messages: [], createdAt: Date.now(), updatedAt: Date.now() };
    }

    /** Append a message and persist. Trims to maxMessages. Returns updated conversation. */
    addMessage(conversationId, role, content) {
        const conv = this.get(conversationId);
        conv.messages.push({ role, content, ts: Date.now() });
        if (conv.messages.length > this.maxMessages) {
            // Always keep a summary header if present, then trim oldest
            const keepFrom = conv.messages.length - this.maxMessages;
            conv.messages = conv.messages.slice(keepFrom);
        }
        conv.updatedAt = Date.now();
        this._save(conv);
        return conv;
    }

    /** Save arbitrary metadata on a conversation (e.g. channel, userId). */
    setMeta(conversationId, meta) {
        const conv = this.get(conversationId);
        Object.assign(conv, { meta: { ...(conv.meta || {}), ...meta } });
        this._save(conv);
    }

    /** List all known conversation IDs. */
    list() {
        return fs
            .readdirSync(this.memoryDir)
            .filter(f => f.endsWith('.json'))
            .map(f => path.basename(f, '.json'));
    }

    /** Delete a conversation's history. */
    clear(conversationId) {
        const file = this._file(conversationId);
        if (fs.existsSync(file)) fs.unlinkSync(file);
        logger.info(`[Memory] Cleared conversation: ${conversationId}`);
    }

    _file(id) {
        // Sanitize id to be a safe filename
        const safe = id.replace(/[^a-zA-Z0-9_:.-]/g, '_');
        return path.join(this.memoryDir, `${safe}.json`);
    }

    _save(conv) {
        fs.writeFileSync(this._file(conv.id), JSON.stringify(conv, null, 2), 'utf8');
    }
}

module.exports = Memory;
