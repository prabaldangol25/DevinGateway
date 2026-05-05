'use strict';

const MemorySQLite  = require('./memory-sqlite');
const WorkerManager = require('./worker-manager');
const MessageQueue  = require('./queue');
const Conductor     = require('./conductor');
const ApprovalManager = require('./approvals');
const logger        = require('./logger');

/**
 * Core gateway — routes messages from any channel through Devin,
 * with SQLite memory, crew routing (Conductor), and approval workflow.
 */
class Gateway {
    constructor(config, memoryDir) {
        this.config = config;

        // SQLite memory (FTS-enabled, replaces JSON memory)
        this.memory = new MemorySQLite(memoryDir, config.memory || {});

        this.workers = WorkerManager.fromConfig(config);

        // Per-conversation serial queue
        this.queue = new MessageQueue();

        // Conductor — crew router
        this.conductor = new Conductor(
            config.crews || [],
            config.systemPrompt || 'You are a helpful personal AI assistant. Be concise and actionable.'
        );

        // Approval manager (shared with channels)
        this.approvals = new ApprovalManager(config.approvals || {});

        this._channels = [];
    }

    /**
     * Process an incoming message from any channel.
     *
     * @param {object} msg
     * @param {string} msg.channel          - "telegram" | "discord" | "file-inbox" | "scheduler"
     * @param {string} msg.conversationId   - unique thread key
     * @param {string} msg.userId
     * @param {string} msg.text
     * @param {object} [msg.metadata]       - channel-specific data (e.g. chatId for Telegram)
     * @returns {Promise<string>}
     */
    processMessage(msg) {
        return this.queue.add(msg.conversationId, () => this._handle(msg));
    }

    async _handle({ channel, conversationId, userId, text, metadata = {} }) {
        logger.info(`[Gateway] ← ${channel}  conv=${conversationId}  user=${userId}`);

        // 1. Route to crew
        const crew = this.conductor.route(text);

        // 2. Persist incoming message
        this.memory.addMessage(conversationId, 'user', text);
        this.memory.setMeta(conversationId, { channel, userId });

        // 3. FTS — search past history for relevant context
        const pastHits = this.memory.search(text, {
            excludeId: conversationId,
            limit: 3,
        });

        // 4. Build prompt
        const permMode = metadata.permissionMode || this.config.devin?.permissionMode || 'auto';
        const prompt   = this._buildPrompt(conversationId, channel, userId, text, crew.systemPrompt, pastHits);

        // 5. Run Devin
        let response;
        try {
            response = await this.workers.run({
                prompt,
                permissionMode: permMode,
                conversationId,
                channel,
                userId,
                crew: crew.name,
            }, metadata.worker);
        } catch (err) {
            logger.error(`[Gateway] Devin error: ${err.message}`);
            response = `Sorry, I ran into an error processing that: ${err.message}`;
        }

        // 6. Persist response
        this.memory.addMessage(conversationId, 'assistant', response);
        logger.info(`[Gateway] → ${channel}  conv=${conversationId}  crew=${crew.name}  len=${response.length}`);

        return response;
    }

    _buildPrompt(conversationId, channel, userId, currentText, systemPrompt, pastHits) {
        let prompt = systemPrompt + '\n\n';

        // Inject relevant past context from FTS search
        if (pastHits.length > 0) {
            prompt += '--- Relevant past context (from memory search) ---\n';
            for (const hit of pastHits) {
                const label = hit.role === 'user' ? 'Past User' : 'Past Assistant';
                prompt += `[${hit.conversation_id}] ${label}: ${hit.snippet}\n`;
            }
            prompt += '\n';
        }

        // Recent conversation history (current thread)
        const conv    = this.memory.get(conversationId);
        const history = conv.messages.slice(0, -1).slice(-10); // exclude current message

        if (history.length > 0) {
            prompt += `--- Recent conversation (${channel}, user: ${userId}) ---\n`;
            for (const m of history) {
                prompt += `${m.role === 'user' ? `User (${userId})` : 'Assistant'}: ${m.content}\n`;
            }
            prompt += '\n';
        }

        prompt += `--- Current message from ${channel} (user: ${userId}) ---\n`;
        prompt += currentText;

        return prompt;
    }

    registerChannel(ch) { this._channels.push(ch); }

    async shutdown() {
        logger.info('[Gateway] Shutting down…');
        for (const ch of this._channels) {
            if (typeof ch.stop === 'function') await ch.stop();
        }
        await this.workers.shutdown();
        this.memory.close();
    }
}

module.exports = Gateway;
