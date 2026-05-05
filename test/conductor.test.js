'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const Conductor = require('../src/conductor');

test('routes to default when no crews are configured', () => {
    const conductor = new Conductor([], 'default prompt');

    assert.deepEqual(conductor.route('please fix this bug'), {
        name: 'default',
        systemPrompt: 'default prompt',
    });
});

test('routes to the crew with the highest trigger score', () => {
    const conductor = new Conductor([
        {
            name: 'Coder',
            triggers: ['fix', 'debug'],
            systemPrompt: 'coding prompt',
        },
        {
            name: 'Researcher',
            triggers: ['research'],
            systemPrompt: 'research prompt',
        },
    ], 'default prompt');

    assert.deepEqual(conductor.route('please debug and fix this issue'), {
        name: 'Coder',
        systemPrompt: 'coding prompt',
    });
});

test('falls back to default when no triggers match', () => {
    const conductor = new Conductor([
        {
            name: 'Coder',
            triggers: ['fix'],
            systemPrompt: 'coding prompt',
        },
    ], 'default prompt');

    assert.deepEqual(conductor.route('hello there'), {
        name: 'default',
        systemPrompt: 'default prompt',
    });
});
