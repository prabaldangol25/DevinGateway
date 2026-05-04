'use strict';

const cron = require('node-cron');
const fs = require('fs');
const path = require('path');
const logger = require('./logger');

/**
 * Scheduler — runs recurring Devin tasks on a cron schedule.
 *
 * Each job in config.scheduler.jobs can:
 *   - Send a literal prompt OR load a prompt from a promptFile
 *   - Route through the gateway (picks up memory, queuing, etc.)
 *   - Optionally write output to a file instead of (or in addition to) a channel
 *
 * Example job config:
 * {
 *   "name": "Morning Briefing",
 *   "schedule": "0 8 * * 1-5",
 *   "promptFile": "C:\\Users\\pdangol\\prompts\\morning-briefing.txt",
 *   "outputFile": "C:\\Users\\pdangol\\devin-logs\\morning-briefing.md",
 *   "conversationId": "scheduler:morning-briefing"
 * }
 */
class Scheduler {
    constructor(config, gateway) {
        this.jobs = config.jobs || [];
        this.gateway = gateway;
        this._tasks = [];
    }

    start() {
        if (this.jobs.length === 0) {
            logger.info('[Scheduler] No jobs configured');
            return;
        }

        for (const job of this.jobs) {
            if (!cron.validate(job.schedule)) {
                logger.warn(`[Scheduler] Invalid cron expression for job "${job.name}": ${job.schedule}`);
                continue;
            }

            const task = cron.schedule(job.schedule, () => this._run(job), {
                scheduled: true,
                timezone: job.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone,
            });

            this._tasks.push(task);
            logger.info(`[Scheduler] Registered "${job.name}" — ${job.schedule}`);
        }
    }

    async _run(job) {
        logger.info(`[Scheduler] Running job: ${job.name}`);
        let prompt;

        try {
            if (job.promptFile) {
                prompt = fs.readFileSync(job.promptFile, 'utf8').trim();
            } else if (job.prompt) {
                prompt = job.prompt;
            } else {
                logger.warn(`[Scheduler] Job "${job.name}" has no prompt or promptFile, skipping`);
                return;
            }

            const conversationId = job.conversationId || `scheduler:${job.name.replace(/\s+/g, '-').toLowerCase()}`;

            const response = await this.gateway.processMessage({
                channel: 'scheduler',
                conversationId,
                userId: 'scheduler',
                text: prompt,
            });

            // Write to output file if configured
            if (job.outputFile) {
                fs.mkdirSync(path.dirname(job.outputFile), { recursive: true });
                fs.writeFileSync(job.outputFile, response, 'utf8');
                logger.info(`[Scheduler] Output written to: ${job.outputFile}`);
            }

            logger.info(`[Scheduler] Job "${job.name}" complete (${response.length} chars)`);
        } catch (err) {
            logger.error(`[Scheduler] Job "${job.name}" failed: ${err.message}`);
        }
    }

    stop() {
        for (const task of this._tasks) task.stop();
        logger.info('[Scheduler] All jobs stopped');
    }
}

module.exports = Scheduler;
