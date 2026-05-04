'use strict';

const logger = require('./logger');

/**
 * Per-key sequential message queue.
 * Messages for the same conversation are processed one at a time
 * so Devin is never called concurrently for the same thread.
 * Different conversations can run in parallel.
 */
class MessageQueue {
    constructor() {
        // key → Promise (tail of the chain for that key)
        this._tails = new Map();
    }

    /**
     * Enqueue a task under a key (e.g. conversationId).
     * @param {string} key
     * @param {() => Promise<any>} fn
     * @returns {Promise<any>}
     */
    add(key, fn) {
        const prev = this._tails.get(key) || Promise.resolve();
        const next = prev
            .catch(() => {}) // don't let prior errors block the queue
            .then(() => fn())
            .finally(() => {
                // Clean up if this is still the tail
                if (this._tails.get(key) === next) {
                    this._tails.delete(key);
                }
            });
        this._tails.set(key, next);
        return next;
    }

    /** Number of active conversation queues. */
    get activeKeys() {
        return this._tails.size;
    }
}

module.exports = MessageQueue;
