'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const WorkerManager = require('../src/worker-manager');

test('registers and runs the default worker', async () => {
    const manager = new WorkerManager({ defaultWorker: 'fake' });
    const calls = [];

    manager.register({
        name: 'fake',
        async run(task) {
            calls.push(task);
            return 'done';
        },
    });

    const response = await manager.run({ prompt: 'hello' });

    assert.equal(response, 'done');
    assert.deepEqual(calls, [{ prompt: 'hello' }]);
});

test('runs a named worker', async () => {
    const manager = new WorkerManager({ defaultWorker: 'first' });

    manager.register({ name: 'first', async run() { return 'first'; } });
    manager.register({ name: 'second', async run() { return 'second'; } });

    assert.equal(await manager.run({ prompt: 'hello' }, 'second'), 'second');
});

test('reports missing workers', async () => {
    const manager = new WorkerManager();

    await assert.rejects(() => manager.run({ prompt: 'hello' }, 'missing'), /Worker not found: missing/);
});

test('returns worker status snapshots', () => {
    const manager = new WorkerManager({ defaultWorker: 'fake' });

    manager.register({
        name: 'fake',
        async run() { return 'done'; },
        status() { return { name: 'fake', state: 'idle' }; },
    });

    assert.deepEqual(manager.status(), [{ name: 'fake', state: 'idle' }]);
});
