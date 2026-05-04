'use strict';

const fs = require('fs');
const path = require('path');
const chokidar = require('chokidar');
const logger = require('../logger');

/**
 * File-Inbox channel — watches a directory for *.txt task files,
 * runs each through Devin, writes results to outbox, and archives originals.
 *
 * Extends the existing inbox/outbox/processed workflow you already have.
 */
class FileInboxChannel {
    constructor(config, gateway) {
        this.config = {
            inboxDir:    config.inboxDir    || 'C:\\Users\\pdangol\\inbox',
            outboxDir:   config.outboxDir   || 'C:\\Users\\pdangol\\outbox',
            processedDir:config.processedDir|| 'C:\\Users\\pdangol\\processed',
            ...config,
        };
        this.gateway = gateway;
        this.watcher = null;
        this._processing = new Set(); // guard against duplicate events
    }

    start() {
        const { inboxDir, outboxDir, processedDir } = this.config;
        [inboxDir, outboxDir, processedDir].forEach(d => fs.mkdirSync(d, { recursive: true }));

        this.watcher = chokidar.watch(path.join(inboxDir, '*.txt'), {
            ignoreInitial: false, // process files already in inbox on startup
            awaitWriteFinish: { stabilityThreshold: 600, pollInterval: 100 },
            persistent: true,
        });

        this.watcher.on('add', filePath => this._onFile(filePath));
        this.watcher.on('error', err => logger.error('[FileInbox] Watcher error:', err.message));

        logger.info(`[FileInbox] Watching: ${inboxDir}`);
        logger.info(`[FileInbox] Outbox:   ${outboxDir}`);
        logger.info(`[FileInbox] Archive:  ${processedDir}`);
    }

    async _onFile(filePath) {
        if (this._processing.has(filePath)) return;
        this._processing.add(filePath);

        const fileName = path.basename(filePath);
        const baseName = path.basename(fileName, '.txt');
        logger.info(`[FileInbox] New task: ${fileName}`);

        try {
            const text = fs.readFileSync(filePath, 'utf8').trim();
            if (!text) {
                logger.warn(`[FileInbox] Skipping empty file: ${fileName}`);
                return;
            }

            const response = await this.gateway.processMessage({
                channel: 'file-inbox',
                conversationId: `file:${baseName}`,
                userId: 'file-inbox',
                text,
            });

            // Write result
            const outFile = path.join(this.config.outboxDir, `${baseName}-result.txt`);
            fs.writeFileSync(outFile, response, 'utf8');
            logger.info(`[FileInbox] Result written: ${outFile}`);

            // Archive original
            const archiveFile = path.join(this.config.processedDir, fileName);
            fs.renameSync(filePath, archiveFile);
            logger.info(`[FileInbox] Archived: ${archiveFile}`);
        } catch (err) {
            logger.error(`[FileInbox] Error processing ${fileName}: ${err.message}`);
        } finally {
            this._processing.delete(filePath);
        }
    }

    stop() {
        if (this.watcher) {
            this.watcher.close();
            logger.info('[FileInbox] Watcher stopped');
        }
    }
}

module.exports = FileInboxChannel;
