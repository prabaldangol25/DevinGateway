'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const MessageQueue = require('../src/queue');

test('runs tasks for the same key sequentially', async () => {
    const queue = new MessageQueue();
    const events = [];

    const first = queue.add('conversation', async () => {
        events.push('first:start');
        await new Promise(resolve => setTimeout(resolve, 20));
        events.push('first:end');
        return 'first';
    });

    const second = queue.add('conversation', async () => {
        events.push('second:start');
        events.push('second:end');
        return 'second';
    });

    assert.equal(await first, 'first');
    assert.equal(await second, 'second');
    assert.deepEqual(events, ['first:start', 'first:end', 'second:start', 'second:end']);
    assert.equal(queue.activeKeys, 0);
});

test('continues processing a key after a prior task fails', async () => {
    const queue = new MessageQueue();

    const failure = queue.add('conversation', async () => {
        throw new Error('boom');
    });

    const success = queue.add('conversation', async () => 'ok');

    await assert.rejects(failure, /boom/);
    assert.equal(await success, 'ok');
    assert.equal(queue.activeKeys, 0);
});

test('allows different keys to run without waiting for each other', async () => {
    const queue = new MessageQueue();
    const events = [];

    const slow = queue.add('slow', async () => {
        events.push('slow:start');
        await new Promise(resolve => setTimeout(resolve, 30));
        events.push('slow:end');
    });

    const fast = queue.add('fast', async () => {
        events.push('fast:start');
        events.push('fast:end');
    });

    await Promise.all([slow, fast]);

    assert.equal(events[0], 'slow:start');
    assert.equal(events[1], 'fast:start');
    assert.equal(events[2], 'fast:end');
    assert.equal(events[3], 'slow:end');
    assert.equal(queue.activeKeys, 0);
});
