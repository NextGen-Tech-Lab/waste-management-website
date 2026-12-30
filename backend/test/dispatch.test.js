import test from 'node:test';
import assert from 'node:assert/strict';
import { forecast, countReports, completePickup, planDispatch, roadMinutes } from '../src/services/dispatch.js';

const now = 100000;
const samples = (...values) => values.map((fill,i) => ({ fill, at: now - (values.length - i - 1) * 6000 }));
const route = {
  segments: [{ cumulativeEndKm: 1, distanceKm: 1 }, { cumulativeEndKm: 3, distanceKm: 2 }],
  points: [[], [0,0,30], [0,0,60]], totalDistanceKm: 3, isEnabled: true,
  binIds: ['A','B'], stopDistances: [1,2],
};
function setup() {
  const binsByCode = {};
  for (const binId of route.binIds) binsByCode[binId] = {
    binId, capacity: 120, dynamicFillLevel: 86, readings: [], location: [13,80], dbId: binId,
  };
  return { binsByCode, routes: ['2','1'].map(routeId => ({ ...route, routeId })),
    trucks: ['2','1'].map(vehicleId => ({ vehicleId, routeId: vehicleId, isEnabled: true,
      currentLoad: 0, capacity: 120, totalCollections: 0, progressKm: 0 })) };
}

test('median resists a spike and separates threshold from capacity', () => {
  assert.deepEqual(forecast(samples(55,56,57,75),now), { rate:10, thresholdMinutes:1, overflowMinutes:2.5 });
});
test('unknown for too few, stale, flat or post-reset samples', () => {
  for (const r of [[],samples(10,11), samples(10,11,12,12,12), samples(60,61,0,1)]) {
    assert.equal(forecast(r,now).rate,null);
  }
  assert.equal(forecast(samples(10,11,12),now+13000).rate,null);
});
test('forward ETA integrates changing road speeds and wraparound', () => {
  assert.equal(roadMinutes(route,0,2),3);
  assert.equal(roadMinutes(route,2.5,1),2.5);
});
test('one job per truck, deterministic tie, pause and reclaim', () => {
  const s = setup();
  const [a,b] = planDispatch(s,[],now);
  assert.equal(a.vehicleId,'1');
  assert.equal(b.vehicleId,'2');
  s.trucks[1].isEnabled = false;
  const [next,waiting] = planDispatch(s,[],now+1);
  assert.equal(next.vehicleId,'2');
  assert.ok(next.version > a.version);
  assert.equal(waiting.status,'Waiting');
  assert.ok(planDispatch(s,[],now+40000)[0].version > next.version);
});
test('paused routes, full trucks and hazardous stops cannot be assigned', () => {
  const s = setup();
  s.routes[0].isEnabled = false;
  s.trucks[1].currentLoad = 30;
  s.binsByCode.B.wasteType = 'hazardous';
  assert.deepEqual(planDispatch(s,[],now).map(r => r.status), ['Waiting','Manual review']);
});
test('forecast outranks routine and projected load must fit', () => {
  const s = setup();
  Object.assign(s.binsByCode.B,{dynamicFillLevel:70,readings:samples(68,69,70)});
  s.binsByCode.A.dynamicFillLevel = 55;
  s.trucks[1].currentLoad = 10;
  const [row] = planDispatch(s,[],now);
  assert.equal(row.binId,'B');
  assert.equal(row.priority,3);
  assert.equal(row.vehicleId,'2');
});
test('distinct reporters, exact bin preferred, ignore previous cycle', () => {
  const bin = setup().binsByCode.A;
  bin.lastCollectedAt = new Date(now);
  const recent = { userId:'one', binId:'A', createdAt:new Date(now+1) };
  const other = {userId:'two',location:{coordinates:[80,13]},createdAt:recent.createdAt};
  assert.equal(countReports(bin,[recent,recent,other,{...other,userId:'three',binId:'B'},
    {...recent,userId:'four',createdAt:new Date(0)}]),2);
});
test('only current owner/version can complete once within lease and capacity', () => {
  const s = setup(), bin = s.binsByCode.A;
  const [job] = planDispatch(s,[],now);
  const [other,owner] = s.trucks;
  assert.equal(completePickup(bin,other,job.version,now),0);
  assert.equal(completePickup(bin,owner,job.version-1,now),0);
  assert.equal(completePickup(bin,owner,job.version,now+30000),0);
  owner.currentLoad=50;
  assert.equal(completePickup(bin,owner,job.version,now),0);
  owner.currentLoad=0;
  assert.equal(completePickup(bin,owner,job.version,now),104);
  assert.equal(completePickup(bin,owner,job.version,now),0);
  assert.equal(owner.totalCollections,1);
  assert.deepEqual(bin.readings,[{fill:0,at:now}]);
});
