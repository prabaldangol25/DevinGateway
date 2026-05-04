'use strict';

const https = require('https');
const TelegramBot = require('node-telegram-bot-api');
const logger = require('../logger');

// Corporate SSL-inspection proxy bypass
const tlsAgent = new https.Agent({ rejectUnauthorized: false });

const MAX_TELEGRAM_LEN  = 4096;
const TYPING_INTERVAL_MS = 4500;

/**
 * Telegram channel — long-polling bot with:
 *  - Crew routing (via gateway Conductor)
 *  - Approval workflow (inline Approve/Deny keyboard)
 *  - Auto-split for long responses
 */
class TelegramChannel {
    constructor(config, gateway) {
        this.config       = config;
        this.gateway      = gateway;
        this.bot          = null;
        this._reconnectDelay = 5000;   // start at 5s, doubles each attempt
        this._reconnecting   = false;
        this._stopped        = false;
    }

    start() {
        const { token, allowedUsers = [] } = this.config;
        if (!token) throw new Error('[Telegram] Missing bot token');
        this._token       = token;
        this._allowedUsers = allowedUsers;
        this._initBot(token, allowedUsers);
    }

    _initBot(token, allowedUsers) {
        this.bot = new TelegramBot(token, {
            // Short-polling (timeout=0): returns immediately, retries every 1s.
            // Avoids 409 Conflict caused by stale long-poll connections on restart.
            polling: { interval: 1000, autoStart: true, params: { timeout: 0 } },
            request: { agent: tlsAgent },
        });

        this.bot.on('message',        msg => this._onMessage(msg, allowedUsers));
        this.bot.on('callback_query', q   => this._onCallback(q));
        this.bot.on('polling_error',  err => this._onPollingError(err));

        logger.info('[Telegram] Channel started (long-polling)');
    }

    // ── Incoming messages ────────────────────────────────────

    async _onMessage(msg, allowedUsers) {
        const chatId = msg.chat.id;
        const userId = msg.from?.id;
        const text   = (msg.text || '').trim();
        if (!text) return;

        // Authorization
        if (allowedUsers.length > 0 && !allowedUsers.includes(userId)) {
            await this.bot.sendMessage(chatId, 'You are not authorized to use this bot.');
            logger.warn(`[Telegram] Blocked user: ${userId}`);
            return;
        }

        // Built-in commands
        if (text === '/start') return this._sendHelp(chatId);
        if (text === '/help')  return this._sendHelp(chatId);
        if (text === '/clear') {
            this.gateway.memory.clear(`telegram:${chatId}`);
            return this.bot.sendMessage(chatId, 'Conversation cleared.');
        }
        if (text === '/search') {
            return this.bot.sendMessage(chatId, 'Usage: /search <keywords>\nSearches your full conversation history.');
        }
        if (text.startsWith('/search ')) {
            return this._handleSearch(chatId, text.slice(8).trim());
        }
        if (text === '/crews') {
            return this._handleCrews(chatId);
        }

        // ── Approval workflow ────────────────────────────────
        const trigger = this.gateway.approvals.check(text);
        if (trigger) {
            const approvalId = `tg:${chatId}:${Date.now()}`;
            await this.bot.sendMessage(chatId,
                `⚡ This action may be sensitive (detected: "${trigger}").\n` +
                `Proceed with elevated permissions?`,
                {
                    reply_markup: {
                        inline_keyboard: [[
                            { text: '✅ Approve', callback_data: `approve:${approvalId}` },
                            { text: '❌ Deny',    callback_data: `deny:${approvalId}`    },
                        ]],
                    },
                }
            );

            // Register the pending approval and wait
            const approved = await this.gateway.approvals.request(approvalId);
            if (!approved) {
                return this.bot.sendMessage(chatId, '❌ Action denied (or timed out). Not proceeding.');
            }
            // Proceed with dangerous mode
            await this._processAndReply(chatId, userId, text, { permissionMode: 'dangerous' });
            return;
        }

        // ── Normal flow ──────────────────────────────────────
        await this._processAndReply(chatId, userId, text);
    }

    // ── Approval callback (inline keyboard tap) ──────────────

    async _onCallback(q) {
        const data = q.data || '';
        const chatId = q.message?.chat?.id;

        if (data.startsWith('approve:') || data.startsWith('deny:')) {
            const approved   = data.startsWith('approve:');
            const approvalId = data.slice(approved ? 8 : 5);

            const found = this.gateway.approvals.resolve(approvalId, approved);
            const ackText = found
                ? (approved ? '✅ Approved — proceeding.' : '❌ Denied — cancelled.')
                : '⚠️ This approval already expired.';

            // Edit the original message to remove buttons
            await this.bot.editMessageText(ackText, {
                chat_id:    chatId,
                message_id: q.message.message_id,
            }).catch(() => {});

            await this.bot.answerCallbackQuery(q.id).catch(() => {});
        }
    }

    // ── Helpers ──────────────────────────────────────────────

    async _processAndReply(chatId, userId, text, metadata = {}) {
        const typingTimer = this._startTyping(chatId);
        try {
            const response = await this.gateway.processMessage({
                channel:        'telegram',
                conversationId: `telegram:${chatId}`,
                userId:         String(userId),
                text,
                metadata,
            });
            clearInterval(typingTimer);
            await this._sendLong(chatId, response);
        } catch (err) {
            clearInterval(typingTimer);
            logger.error(`[Telegram] Error: ${err.message}`);
            await this.bot.sendMessage(chatId, `Error: ${err.message}`);
        }
    }

    async _handleSearch(chatId, query) {
        const hits = this.gateway.memory.search(query, { limit: 5 });
        if (hits.length === 0) {
            return this.bot.sendMessage(chatId, `No results found for: "${query}"`);
        }
        let reply = `🔍 *Search results for "${query}":*\n\n`;
        for (const h of hits) {
            reply += `[${h.conversation_id}] ${h.role}: ${h.snippet}\n\n`;
        }
        await this._sendLong(chatId, reply);
    }

    async _handleCrews(chatId) {
        const crews = this.gateway.config.crews || [];
        if (crews.length === 0) {
            return this.bot.sendMessage(chatId, 'No crew members configured. Add them in config.json → "crews".');
        }
        let msg = '👥 *Crew members:*\n\n';
        for (const c of crews) {
            msg += `*${c.name}*\nTriggers: ${(c.triggers || []).join(', ')}\n\n`;
        }
        await this._sendLong(chatId, msg);
    }

    _sendHelp(chatId) {
        return this.bot.sendMessage(chatId,
            '*Devin Gateway*\n\n' +
            'Just send a message and Devin will respond.\n\n' +
            '*Commands:*\n' +
            '/clear — forget this conversation\n' +
            '/search <terms> — search conversation history\n' +
            '/crews — list available crew members\n' +
            '/help — show this message'
        );
    }

    _startTyping(chatId) {
        this.bot.sendChatAction(chatId, 'typing').catch(() => {});
        return setInterval(() => this.bot.sendChatAction(chatId, 'typing').catch(() => {}), TYPING_INTERVAL_MS);
    }

    async _sendLong(chatId, text) {
        if (text.length <= MAX_TELEGRAM_LEN) {
            await this.bot.sendMessage(chatId, text);
            return;
        }
        const chunks = [];
        let current = '';
        for (const line of text.split('\n')) {
            const candidate = current ? `${current}\n${line}` : line;
            if (candidate.length > MAX_TELEGRAM_LEN) {
                if (current) chunks.push(current);
                current = line.slice(0, MAX_TELEGRAM_LEN);
            } else {
                current = candidate;
            }
        }
        if (current) chunks.push(current);
        for (const chunk of chunks) await this.bot.sendMessage(chatId, chunk);
    }

    stop() {
        this._stopped = true;
        if (this.bot) { this.bot.stopPolling(); logger.info('[Telegram] Stopped'); }
    }

    // ── Polling error + auto-reconnect ───────────────────────

    _onPollingError(err) {
        logger.error('[Telegram] Polling error:', err.message);

        const is409     = (err.message || '').includes('409 Conflict');
        const isEFATAL  = err.code === 'EFATAL' || (err.message || '').includes('EFATAL');

        if (!is409 && !isEFATAL) return;   // ignore transient errors handled by the library

        if (this._reconnecting || this._stopped) return;
        this._reconnecting = true;

        // 409 = another instance is polling; wait longer for it to die off
        const baseDelay = is409 ? 15000 : this._reconnectDelay;
        const delay     = Math.min(baseDelay, 5 * 60 * 1000);

        logger.warn(`[Telegram] ${is409 ? '409 Conflict' : 'Fatal'} — reconnecting in ${delay / 1000}s…`);

        setTimeout(() => {
            if (this._stopped) return;
            try { this.bot.stopPolling(); } catch (_) {}

            this._reconnecting  = false;
            this._reconnectDelay = is409 ? 5000 : Math.min(this._reconnectDelay * 2, 5 * 60 * 1000);
            this._initBot(this._token, this._allowedUsers);
            logger.info('[Telegram] Reconnected successfully.');
            this._reconnectDelay = 5000;   // reset backoff after successful reinit
        }, delay);
    }
}

module.exports = TelegramChannel;
