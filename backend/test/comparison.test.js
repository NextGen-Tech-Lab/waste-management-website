import test from 'node:test';
import assert from 'node:assert/strict';
import { runTrace } from '../src/services/comparison.js';
import { metrics } from '../src/services/checkpoint.js';

function memoryStore() {
  let data;
  return {
    write(group, ops) {
      if (group === 'fleet') data = structuredClone(ops[0].updateOne.update.$set.data);
      return ops.length;
    },
    read() { return structuredClone(data); },
  };
}

test('normal trace repeats without changing live fleet counters', async () => {
  const before = structuredClone(metrics);
  const result = await runTrace(memoryStore(), 'normal');
  assert.equal(result.baseline.writes, 240 * 14);
  assert.equal(result.baseline.batches, 240 * 2);
  for (const counter of [result.baseline, result.optimized]) {
    assert.equal(counter.minutes.reduce((a,b) => a+b), counter.writes);
    assert.ok(counter.bytes > 0);
  }
  assert.ok(result.reduction >= 80 && result.passed);
  assert.ok(result.pickups > 0 && result.pickups === result.recorded);
  assert.equal(result.maxConnectedGap, result.maxGap);
  assert.deepEqual(await runTrace(memoryStore(), 'normal'), result);
  assert.deepEqual(metrics, before);
});

test('recovery trace restores the event ledger and counts the viewer outage separately', async () => {
  const result = await runTrace(memoryStore(), 'recovery');
  assert.ok(result.maxConnectedGap <= 15 && result.maxGap >= 20);
  assert.ok(result.timeline.some(e => e.text.includes('restored')));
  assert.ok(result.timeline.some(e => e.text.includes('paused')));
  assert.ok(result.same && result.passed);
});

test('missing acknowledgments stop the comparison', async () => {
  await assert.rejects(runTrace({ write: () => 0 }, 'normal'), /Incomplete replay write/);
});

test('a corrupted stored pickup cannot produce a passing score', async () => {
  const store = memoryStore();
  const read = store.read;
  store.read = () => {
    const data = read();
    if (data.pickups?.length) data.pickups[0].id = 'wrong';
    return data;
  };
  const result = await runTrace(store, 'normal');
  assert.equal(result.same, false);
  assert.equal(result.passed, false);
});
