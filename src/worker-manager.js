'use strict';

const DevinCliWorker = require('./workers/devin-cli-worker');
const logger = require('./logger');

class WorkerManager {
    constructor(config = {}) {
        this.defaultWorker = config.defaultWorker || 'devin-cli';
        this._workers = new Map();
    }

    static fromConfig(config = {}) {
        const manager = new WorkerManager(config.workers || {});
        const workerConfig = config.workers?.devinCli || config.devin || {};
        manager.register(new DevinCliWorker({
            name: 'devin-cli',
            devin: workerConfig,
        }));
        return manager;
    }

    register(worker) {
        if (!worker || !worker.name) throw new Error('Worker must have a name');
        if (typeof worker.run !== 'function') throw new Error(`Worker "${worker.name}" must implement run()`);
        this._workers.set(worker.name, worker);
        logger.info(`[Workers] Registered: ${worker.name}`);
        return worker;
    }

    get(name = this.defaultWorker) {
        const worker = this._workers.get(name);
        if (!worker) throw new Error(`Worker not found: ${name}`);
        return worker;
    }

    async run(task, workerName = this.defaultWorker) {
        return this.get(workerName).run(task);
    }

    stream(task, workerName = this.defaultWorker) {
        const worker = this.get(workerName);
        if (typeof worker.stream !== 'function') throw new Error(`Worker "${worker.name}" does not support stream()`);
        return worker.stream(task);
    }

    status() {
        return Array.from(this._workers.values()).map(worker => (
            typeof worker.status === 'function'
                ? worker.status()
                : { name: worker.name, state: 'unknown' }
        ));
    }

    async shutdown() {
        for (const worker of this._workers.values()) {
            if (typeof worker.stop === 'function') await worker.stop();
        }
    }
}

module.exports = WorkerManager;
