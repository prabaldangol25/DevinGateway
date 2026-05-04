'use strict';

const fs   = require('fs');
const path = require('path');
const logger = require('./logger');

/**
 * Autonomous TODO mode — Hermes-inspired unattended task runner.
 *
 * Watches a TODO.md file for unchecked items:
 *   - [ ] Buy milk
 *   - [ ] Fix the auth bug in sap-auto
 *
 * For each unchecked item it:
 *  1. Sends the item to Devin via the gateway
 *  2. Checks off the item in the file  (- [x] ...)
 *  3. Appends Devin's response as a blockquote below the item
 *  4. Optionally notifies via Telegram
 *
 * Config shape (config.json → "autonomous"):
 * {
 *   "enabled": true,
 *   "todoFile": "C:\\Users\\pdangol\\TODO.md",
 *   "intervalSeconds": 60,
 *   "notifyTelegram": true,    // send result to your Telegram chat
 *   "telegramChatId": 7401541124,
 *   "permissionMode": "auto"
 * }
 */
class AutonomousMode {
    constructor(config, gateway, telegramBot = null) {
        this.todoFile       = config.todoFile || path.join(process.env.USERPROFILE || '~', 'TODO.md');
        this.intervalMs     = (config.intervalSeconds || 60) * 1000;
        this.notifyTelegram = config.notifyTelegram !== false && !!telegramBot;
        this.telegramChatId = config.telegramChatId;
        this.permMode       = config.permissionMode || 'auto';
        this.gateway        = gateway;
        this.telegramBot    = telegramBot;

        this._timer         = null;
        this._running       = false; // prevent overlapping runs
    }

    start() {
        if (!fs.existsSync(this.todoFile)) {
            // Create an empty TODO.md so the user knows where to put tasks
            fs.writeFileSync(this.todoFile,
                '# TODO\n\nAdd tasks below. Devin will pick them up automatically.\n\n',
                'utf8'
            );
            logger.info(`[Autonomous] Created TODO file: ${this.todoFile}`);
        }

        logger.info(`[Autonomous] Watching TODO: ${this.todoFile} (every ${this.intervalMs / 1000}s)`);
        this._timer = setInterval(() => this._tick(), this.intervalMs);

        // Run once immediately on startup
        setImmediate(() => this._tick());
    }

    stop() {
        if (this._timer) { clearInterval(this._timer); this._timer = null; }
        logger.info('[Autonomous] Stopped');
    }

    async _tick() {
        if (this._running) return; // skip if previous run still in progress
        this._running = true;
        try {
            await this._processOnce();
        } finally {
            this._running = false;
        }
    }

    async _processOnce() {
        if (!fs.existsSync(this.todoFile)) return;

        const raw   = fs.readFileSync(this.todoFile, 'utf8');
        const lines = raw.split('\n');

        // Find first unchecked item
        const idx = lines.findIndex(l => /^- \[ \] .+/.test(l.trim()));
        if (idx === -1) return; // nothing to do

        const taskLine = lines[idx].trim();
        const taskText = taskLine.replace(/^- \[ \] /, '').trim();

        logger.info(`[Autonomous] Processing: ${taskText}`);

        // Mark as in-progress with a clock emoji so user can see it's being worked on
        lines[idx] = lines[idx].replace('- [ ]', '- [⏳]');
        fs.writeFileSync(this.todoFile, lines.join('\n'), 'utf8');

        let response;
        try {
            response = await this.gateway.processMessage({
                channel:        'autonomous',
                conversationId: `autonomous:todo`,
                userId:         'autonomous',
                text:           taskText,
                metadata:       { permissionMode: this.permMode },
            });
        } catch (err) {
            response = `Error: ${err.message}`;
            logger.error(`[Autonomous] Task failed: ${err.message}`);
        }

        // Re-read file in case it was edited while Devin was running
        const updated = fs.readFileSync(this.todoFile, 'utf8').split('\n');
        const doneIdx = updated.findIndex(l => l.includes(`[⏳] ${taskText}`));

        if (doneIdx !== -1) {
            // Check off the item
            updated[doneIdx] = updated[doneIdx].replace('[⏳]', '[x]');

            // Append Devin's response as a quoted block below the item
            const responseLines = response.split('\n').map(l => `  > ${l}`);
            updated.splice(doneIdx + 1, 0, '', ...responseLines, '');

            fs.writeFileSync(this.todoFile, updated.join('\n'), 'utf8');
        }

        logger.info(`[Autonomous] Done: ${taskText}`);

        // Telegram notification
        if (this.notifyTelegram && this.telegramBot && this.telegramChatId) {
            const preview = response.length > 500 ? response.slice(0, 500) + '…' : response;
            await this.telegramBot.sendMessage(
                this.telegramChatId,
                `✅ *TODO done:* ${taskText}\n\n${preview}`
            ).catch(err => logger.warn(`[Autonomous] Telegram notify failed: ${err.message}`));
        }
    }
}

module.exports = AutonomousMode;
