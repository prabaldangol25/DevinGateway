'use strict';

const DevinRunner = require('../devin-runner');

class DevinCliWorker {
    constructor(config = {}) {
        this.name = config.name || 'devin-cli';
        this.type = 'devin-cli';
        this.runner = config.runner || new DevinRunner(config.devin || config);
        this.state = 'idle';
        this.lastStartedAt = null;
        this.lastFinishedAt = null;
        this.lastError = null;
        this.tasksCompleted = 0;
        this.tasksFailed = 0;
    }

    async run(task = {}) {
        if (!task.prompt) throw new Error('DevinCliWorker task requires a prompt');

        this.state = 'running';
        this.lastStartedAt = Date.now();
        this.lastError = null;

        try {
            const response = await this.runner.run(task.prompt, {
                permissionMode: task.permissionMode,
            });
            this.tasksCompleted++;
            this.state = 'idle';
            this.lastFinishedAt = Date.now();
            return response;
        } catch (err) {
            this.tasksFailed++;
            this.state = 'failed';
            this.lastError = err.message;
            this.lastFinishedAt = Date.now();
            throw err;
        }
    }

    stream(task = {}) {
        if (!task.prompt) throw new Error('DevinCliWorker task requires a prompt');
        return this.runner.stream(task.prompt, {
            permissionMode: task.permissionMode,
        });
    }

    status() {
        return {
            name: this.name,
            type: this.type,
            state: this.state,
            lastStartedAt: this.lastStartedAt,
            lastFinishedAt: this.lastFinishedAt,
            lastError: this.lastError,
            tasksCompleted: this.tasksCompleted,
            tasksFailed: this.tasksFailed,
        };
    }

    stop() {
        this.state = 'stopped';
    }
}

module.exports = DevinCliWorker;
