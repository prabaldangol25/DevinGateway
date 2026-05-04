'use strict';

const logger = require('./logger');

/**
 * ApprovalManager — Hermes-inspired approval workflow.
 *
 * When a user message contains dangerous keywords, the channel (Telegram)
 * pauses, sends an inline Approve/Deny keyboard, and waits for the user's
 * response before forwarding to Devin with elevated permission mode.
 *
 * Flow:
 *  1. Channel detects trigger word in incoming message
 *  2. Channel calls approvals.request(id, description) → Promise
 *  3. Channel sends Telegram inline keyboard to user
 *  4. User taps ✅ Approve or ❌ Deny
 *  5. Channel calls approvals.resolve(id, approved)
 *  6. Promise resolves → gateway proceeds or cancels
 */
class ApprovalManager {
    constructor(config = {}) {
        this.enabled = config.enabled !== false;

        this.triggerWords = (config.triggerWords || [
            'delete', 'remove', 'rm -rf', 'drop table', 'truncate',
            'format', 'wipe', 'overwrite', 'git push --force',
            'install', 'uninstall', 'npm install', 'pip install',
        ]).map(w => w.toLowerCase());

        this.timeoutMs = (config.timeoutSeconds || 60) * 1000;

        // Map of approvalId → { resolve, timer }
        this._pending = new Map();
    }

    /**
     * Check if a message text contains words that need approval.
     * @returns {string|null} the matched word, or null
     */
    check(text) {
        if (!this.enabled) return null;
        const lower = text.toLowerCase();
        return this.triggerWords.find(w => lower.includes(w)) || null;
    }

    /**
     * Register a pending approval and return a Promise.
     * Resolves with true (approved) or false (denied/timeout).
     *
     * @param {string} approvalId  - unique ID (e.g. "tg:12345:1714000000")
     * @returns {Promise<boolean>}
     */
    request(approvalId) {
        return new Promise(resolve => {
            const timer = setTimeout(() => {
                if (this._pending.has(approvalId)) {
                    this._pending.delete(approvalId);
                    logger.warn(`[Approvals] Timed out — auto-denied: ${approvalId}`);
                    resolve(false);
                }
            }, this.timeoutMs);

            this._pending.set(approvalId, { resolve, timer });
            logger.info(`[Approvals] Awaiting decision: ${approvalId}`);
        });
    }

    /**
     * Resolve a pending approval (called from channel callback_query handler).
     * @param {string}  approvalId
     * @param {boolean} approved
     * @returns {boolean} whether the ID was found
     */
    resolve(approvalId, approved) {
        const entry = this._pending.get(approvalId);
        if (!entry) return false;

        clearTimeout(entry.timer);
        this._pending.delete(approvalId);
        entry.resolve(approved);

        logger.info(`[Approvals] ${approved ? '✅ Approved' : '❌ Denied'}: ${approvalId}`);
        return true;
    }

    get pendingCount() { return this._pending.size; }
}

module.exports = ApprovalManager;
