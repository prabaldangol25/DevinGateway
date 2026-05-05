'use strict';

const { EventEmitter } = require('node:events');
const test = require('node:test');
const assert = require('node:assert/strict');

const DevinCliWorker = require('../src/workers/devin-cli-worker');

test('runs tasks through the configured runner', async () => {
    const calls = [];
    const worker = new DevinCliWorker({
        runner: {
            async run(prompt, opts) {
                calls.push({ prompt, opts });
                return 'response';
            },
        },
    });

    const response = await worker.run({ prompt: 'hello', permissionMode: 'auto' });

    assert.equal(response, 'response');
    assert.equal(worker.status().state, 'idle');
    assert.equal(worker.status().tasksCompleted, 1);
    assert.deepEqual(calls, [{ prompt: 'hello', opts: { permissionMode: 'auto' } }]);
});

test('tracks failed tasks and preserves the error message', async () => {
    const worker = new DevinCliWorker({
        runner: {
            async run() {
                throw new Error('runner failed');
            },
        },
    });

    await assert.rejects(() => worker.run({ prompt: 'hello' }), /runner failed/);

    const status = worker.status();
    assert.equal(status.state, 'failed');
    assert.equal(status.lastError, 'runner failed');
    assert.equal(status.tasksFailed, 1);
});

test('requires a prompt', async () => {
    const worker = new DevinCliWorker({ runner: { async run() { return 'response'; } } });

    await assert.rejects(() => worker.run({}), /requires a prompt/);
    assert.throws(() => worker.stream({}), /requires a prompt/);
});

test('delegates streaming to the configured runner', () => {
    const emitter = new EventEmitter();
    const worker = new DevinCliWorker({
        runner: {
            stream(prompt, opts) {
                assert.equal(prompt, 'hello');
                assert.deepEqual(opts, { permissionMode: 'auto' });
                return emitter;
            },
        },
    });

    assert.equal(worker.stream({ prompt: 'hello', permissionMode: 'auto' }), emitter);
});
