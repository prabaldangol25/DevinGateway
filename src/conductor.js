'use strict';

const logger = require('./logger');

/**
 * Conductor — Hermes-inspired message router.
 *
 * Routes incoming messages to a named "crew member" based on keyword triggers.
 * Each crew member has its own system prompt so Devin behaves differently
 * depending on what the user needs (coding vs research vs Solana, etc.).
 *
 * Config shape (config.json → "crews"):
 * [
 *   {
 *     "name": "Coder",
 *     "triggers": ["code", "debug", "fix", "function", "error", "implement"],
 *     "systemPrompt": "You are an expert software engineer..."
 *   },
 *   {
 *     "name": "Solana",
 *     "triggers": ["solana", "anchor", "wallet", "blockchain", "spl", "token"],
 *     "systemPrompt": "You are a Solana blockchain expert..."
 *   }
 * ]
 *
 * If no crew triggers match, the default gateway systemPrompt is used.
 */
class Conductor {
    constructor(crews = [], defaultSystemPrompt = '') {
        this.defaultSystemPrompt = defaultSystemPrompt;

        this._crews = crews.map(c => ({
            name:         c.name,
            systemPrompt: c.systemPrompt || defaultSystemPrompt,
            triggers:     (c.triggers || []).map(t => t.toLowerCase()),
        }));

        if (this._crews.length > 0) {
            logger.info(`[Conductor] ${this._crews.length} crew member(s): ${this._crews.map(c => c.name).join(', ')}`);
        } else {
            logger.info('[Conductor] No crews configured — using default system prompt');
        }
    }

    /**
     * Pick the best crew member for the message.
     * Returns { name, systemPrompt }.
     */
    route(messageText) {
        if (this._crews.length === 0) {
            return { name: 'default', systemPrompt: this.defaultSystemPrompt };
        }

        const lower = messageText.toLowerCase();

        // Score each crew by number of trigger word hits
        let bestCrew = null;
        let bestScore = 0;

        for (const crew of this._crews) {
            const score = crew.triggers.reduce((s, t) => s + (lower.includes(t) ? 1 : 0), 0);
            if (score > bestScore) {
                bestScore = score;
                bestCrew  = crew;
            }
        }

        if (bestCrew && bestScore > 0) {
            logger.info(`[Conductor] → ${bestCrew.name} (${bestScore} trigger hit(s))`);
            return { name: bestCrew.name, systemPrompt: bestCrew.systemPrompt };
        }

        return { name: 'default', systemPrompt: this.defaultSystemPrompt };
    }
}

module.exports = Conductor;
