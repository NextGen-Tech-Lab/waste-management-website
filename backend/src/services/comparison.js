import { randomUUID } from 'node:crypto';
import { createFleet, advance, checkpoint, projections, CHENNAI_BIN_SEED, geometryVersion } from './fleet.js';
import { planDispatch } from './dispatch.js';
import { needsCheckpoint } from './checkpoint.js';

const start = Date.UTC(2026, 0, 1);
const step = 2500;
const duration = 600000;

function initialFleet() {
  const bins = CHENNAI_BIN_SEED.map(b => ({ ...b, _id: b.binId, capacity: 120 }));
  const state = createFleet(bins, [], start);
  state.savedAt = start;
  state.dispatch = planDispatch(state, [], start);
  return state;
}

function counters() {
  return { writes: 0, bytes: 0, batches: 0, minutes: Array(10).fill(0) };
}

// Both schedules consume the same immutable observations. Use a separate local
// MongoDB collection per run and remove only that run's scratch data.
export async function runTrace(store, scenario) {
  let state = initialFleet();
  let saved = structuredClone(checkpoint(state));
  const reports = [], timeline = [], baseline = counters(), optimized = counters();
  const observed = [], persisted = [];
  let aboveThreshold = 0, maxGap = 0, lastPublished = start, maxConnectedGap = 0;
  let paused = null;
  const event = (second, text) => timeline.push({ second, text });

  async function write(policy, group, ops, minute) {
    if (!ops.length) return;
    const acknowledged = await store.write(group, ops);
    if (acknowledged !== ops.length) throw Error('Incomplete replay write');
    policy.writes += acknowledged;
    policy.batches++;
    policy.bytes += Buffer.byteLength(JSON.stringify(ops));
    policy.minutes[minute] += acknowledged;
  }

  for (let elapsed = step; elapsed <= duration; elapsed += step) {
    const now = start + elapsed;
    const second = elapsed / 1000;
    const minute = Math.floor((elapsed - 1) / 60000);
    advance(state, now);
    if (second === 60) {
      for (const userId of ['a','a','b']) reports.push({ binId: 'CHN-BIN-005', userId, createdAt: new Date(now) });
      event(second, 'Three reports from two residents at Washermanpet Market');
    }
    if (scenario === 'recovery') {
      if (second === 120) {
        const shared = state.dispatch.find(row => row.binId === 'CHN-BIN-009');
        paused = state.trucks.find(t => t.vehicleId === shared.vehicleId) || state.trucks[2];
        paused.isEnabled = false;
        event(second, paused.vehicleId + ' paused on the Guindy route');
      }
      if (second === 180) {
        paused.isEnabled = true;
        event(second, paused.vehicleId + ' resumed');
      }
      if (second === 240) event(second, 'Viewer disconnected for 20 seconds');
      if (second === 260) event(second, 'Viewer reconnected');
    }
    state.dispatch = planDispatch(state, reports, now);
    const owners = state.dispatch.filter(j => j.vehicleId).map(j => j.vehicleId);
    if (new Set(owners).size !== owners.length || state.dispatch.some(j => j.vehicleId && j.manual)) {
      throw Error('Invalid assignment in replay');
    }
    if (second === 120 && paused) {
      const shared = state.dispatch.find(row => row.binId === 'CHN-BIN-009');
      event(second, 'Guindy Junction · ' + (shared.vehicleId || shared.status));
    }
    for (const pickup of (state.pickups || []).slice(observed.length)) {
      observed.push(pickup.id);
      event(second, pickup.binId + ' collected · ' + pickup.litres + ' L');
    }
    aboveThreshold += Object.values(state.binsByCode).filter(b => b.dynamicFillLevel >= 85).length * step / 1000;

    // Simulate the existing visible viewer's 3-second poll, independent of persistence.
    for (let poll = Math.floor((elapsed - step) / 3000) * 3000 + 3000; poll <= elapsed; poll += 3000) {
      if (scenario === 'recovery' && poll >= 240000 && poll < 260000) continue;
      const published = start + Math.floor(poll / step) * step;
      const gap = published - lastPublished;
      maxGap = Math.max(maxGap, gap);
      if (scenario !== 'recovery' || lastPublished >= start + 260000 || poll < 240000) {
        maxConnectedGap = Math.max(maxConnectedGap, gap);
      }
      lastPublished = published;
    }

    const [bins, trucks] = projections(state);
    await write(baseline, 'oldBins', bins, minute);
    await write(baseline, 'oldTrucks', trucks, minute);
    const restart = scenario === 'recovery' && second === 360;
    if (needsCheckpoint(saved, state, now) || restart || elapsed === duration) {
      state.savedAt = now;
      const data = checkpoint(state);
      await write(optimized, 'fleet', [{ updateOne: { filter: { _id: 'fleet' }, update: { $set: { data } } } }], minute);
      const changes = projections(state, saved);
      for (const [i, group] of ['bins','trucks','routes'].entries()) await write(optimized, group, changes[i], minute);
      saved = structuredClone(data);
      const stored = await store.read();
      for (const job of (stored.pickups || []).slice(persisted.length)) persisted.push(job.id);
      if (restart) {
        const routes = state.routes.map((route,i) => ({ ...route, ...stored.routes[i] }));
        state = { ...stored, routes };
        event(second, 'Fleet restored from a test checkpoint');
      }
    }
  }
  const final = await store.read();
  const same = observed.length > 0 && observed.length === new Set(observed).size &&
    JSON.stringify(observed) === JSON.stringify(persisted) &&
    JSON.stringify(observed) === JSON.stringify((final.pickups || []).map(p => p.id)) &&
    observed.length === final.completedPickups;
  const reduction = 100 * (1 - optimized.writes / baseline.writes);
  return { baseline, optimized, reduction, pickups: observed.length, recorded: persisted.length,
    same, aboveThreshold, maxConnectedGap: maxConnectedGap / 1000, maxGap: maxGap / 1000,
    passed: same && reduction >= 80 && maxConnectedGap <= 15000, timeline };
}

async function mongoTrace(db, scenario) {
  const name = 'replay_' + randomUUID();
  const scratch = await db.createCollection(name);
  try {
    return await runTrace({
      async write(group, ops) {
        const commands = ops.map(({ updateOne: { filter, update } }) => ({
          updateOne: { filter: { _id: group + ':' + Object.values(filter)[0] }, update, upsert: true },
        }));
        const result = await scratch.bulkWrite(commands);
        return result.matchedCount + result.upsertedCount;
      },
      async read() { return (await scratch.findOne({ _id: 'fleet:fleet' })).data; },
    }, scenario);
  } finally { await scratch.drop(); }
}

export async function compare(db, scenario) {
  const runs = [];
  for (let i = 0; i < 3; i++) runs.push(await mongoTrace(db, scenario));
  return { scenario, geometryVersion, runs, generatedAt: new Date(), seconds: duration / 1000,
    ticks: duration / step, passed: runs.every(r => r.passed) };
}
