import test from 'node:test';
import assert from 'node:assert/strict';
import { needsCheckpoint } from '../src/services/checkpoint.js';
import { inputs, score, signature } from '../src/services/triageRules.js';
import worker from '../worker/triage.js';
import { decodePhoto } from '../src/services/evidence.js';

const fleet = { savedAt: 0, completedPickups: 1, trucks: [{ currentLoad: 42 }],
  binsByCode: { A: { binId: 'A', version: 1, dynamicFillLevel: 70, status: 'active' } } };

test('routine position and fill updates wait for 30 seconds', () => {
  const state = structuredClone(fleet);
  state.trucks[0].progressKm = 3;
  state.binsByCode.A.dynamicFillLevel++;
  assert.equal(needsCheckpoint(fleet, state, 29999), false);
  assert.equal(needsCheckpoint(fleet, state, 30000), true);
});

test('ownership, pickup, threshold, capacity and unload force a checkpoint', () => {
  for (const change of [
    s => s.binsByCode.A.version++, s => s.completedPickups++, s => s.binsByCode.A.status = 'full',
    s => s.binsByCode.A.dynamicFillLevel = 100, s => s.trucks[0].currentLoad = 0,
  ]) {
    const state = structuredClone(fleet);
    change(state);
    assert.ok(needsCheckpoint(fleet, state, 100));
  }
});

const report = { complaintId: 'event-test', subject: 'Toxic leak', description: 'private street',
  location: [1,2], attachments: ['evidence'], category: 'other', severity: 'low', userId: 'private' };

test('triage request excludes text, identity, evidence and location', () => {
  const input = inputs(report);
  assert.deepEqual(Object.keys(input).sort(), ['category','event','hazard','obstruction','rules','severity']);
  assert.ok(score(input).score >= 95);
});

async function request(timestamp, key) {
  const body = JSON.stringify(inputs(report));
  return worker.fetch(new Request('http://localhost/', { method: 'POST', body, headers: {
    'x-time': String(timestamp), 'x-signature': await signature(key, timestamp, body),
  } }), { SCORER_SECRET: 'local-test' });
}

test('worker and local rules agree for the same event', async () => {
  const response = await request(Date.now(), 'local-test');
  assert.deepEqual(await response.json(), score(inputs(report)));
});

test('worker rejects stale timestamps and invalid signatures', async () => {
  assert.equal((await request(Date.now() - 61000, 'local-test')).status, 403);
  assert.equal((await request(Date.now(), 'wrong')).status, 403);
});

test('mismatched photo headers are rejected', () => {
  assert.equal(decodePhoto('data:image/png;base64,/9j/'), null);
  assert.equal(decodePhoto('data:image/png;base64,aGVsbG8='), null);
});
