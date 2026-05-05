'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const ApprovalManager = require('../src/approvals');

test('detects configured trigger words case-insensitively', () => {
    const approvals = new ApprovalManager({ triggerWords: ['delete', 'npm install'] });

    assert.equal(approvals.check('Please DELETE this file'), 'delete');
    assert.equal(approvals.check('Run npm install first'), 'npm install');
    assert.equal(approvals.check('Read this file'), null);
});

test('does not detect triggers when approvals are disabled', () => {
    const approvals = new ApprovalManager({ enabled: false, triggerWords: ['delete'] });

    assert.equal(approvals.check('delete everything'), null);
});

test('resolves pending approval decisions', async () => {
    const approvals = new ApprovalManager({ timeoutSeconds: 10 });
    const decision = approvals.request('approval-1');

    assert.equal(approvals.pendingCount, 1);
    assert.equal(approvals.resolve('approval-1', true), true);
    assert.equal(await decision, true);
    assert.equal(approvals.pendingCount, 0);
});

test('returns false when resolving an unknown approval', () => {
    const approvals = new ApprovalManager();

    assert.equal(approvals.resolve('missing', true), false);
});

test('auto-denies approvals after timeout', async () => {
    const approvals = new ApprovalManager({ timeoutSeconds: 0.01 });
    const decision = approvals.request('approval-timeout');

    assert.equal(await decision, false);
    assert.equal(approvals.pendingCount, 0);
});
