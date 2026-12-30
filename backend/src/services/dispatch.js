// Percentages are percentage points. All times are Unix milliseconds unless named otherwise.
export function forecast(readings, now) {
  const unknown = { rate: null, thresholdMinutes: null, overflowMinutes: null };
  const samples = readings.filter(({ at, fill }) => Number.isFinite(fill) && fill >= 0 && fill <= 100 &&
    at <= now && now - at <= 90000);
  const last = samples.at(-1);
  if (!last || now - last.at > 12000) return unknown;
  const rates = [];
  for (let i = 1; i < samples.length; i++) {
    const a = samples[i - 1], b = samples[i];
    const dt = b.at - a.at;
    if (dt <= 0 || dt > 12000 || b.fill < a.fill) rates.length = 0;
    else if (b.fill > a.fill) rates.push((b.fill - a.fill) * 60000 / dt);
  }
  if (rates.length < 2 || last.fill === samples.at(-3)?.fill) return unknown;
  rates.sort((a, b) => a - b);
  const mid = Math.floor(rates.length / 2);
  const rate = (rates[mid] + rates[rates.length - 1 - mid]) / 2;
  const minutes = target => Math.max(0, (target - last.fill) / rate);
  return { rate, thresholdMinutes: minutes(85), overflowMinutes: minutes(100) };
}

export function countReports(bin, reports) {
  const users = new Set();
  for (const report of reports) {
    if (bin.lastCollectedAt && report.createdAt <= bin.lastCollectedAt) continue;
    const [lng, lat] = report.location?.coordinates || [];
    // Only infer a match within 60 metres of these widely separated Chennai stops.
    const nearby = Math.hypot((lat - bin.location[0]) * 111000, (lng - bin.location[1]) * 108000) <= 60;
    if (report.binId ? String(report.binId) === bin.dbId : nearby) users.add(String(report.userId));
  }
  return users.size;
}

// Integrate the same road segment speeds used by the animation, including wraparound.
export function roadMinutes(route, progress, stop) {
  const elapsed = km => {
    let minutes = 0;
    for (const [i, segment] of route.segments.entries()) {
      const end = segment.cumulativeEndKm;
      const length = segment.distanceKm - Math.max(0, end - km);
      minutes += Math.max(0, length) * 60 / route.points[i + 1][2];
      if (end >= km) break;
    }
    return minutes;
  };
  return elapsed(stop) - elapsed(progress) + (stop < progress ? elapsed(route.totalDistanceKm) : 0);
}

function assess(state, bin, reports, now) {
  const trend = forecast(bin.readings, now);
  const fill = bin.dynamicFillLevel;
  const manual = bin.wasteType === 'hazardous';
  const count = countReports(bin, reports);
  const candidates = [];
  for (const truck of state.trucks) {
    const route = state.routes.find(r => r.routeId === truck.routeId);
    const index = route.binIds.indexOf(bin.binId);
    if (index < 0) continue;
    const eta = roadMinutes(route, truck.progressKm, route.stopDistances[index]);
    const projected = Math.min(100, fill + eta * (trend.rate ?? 0));
    const excluded = manual ? 'Specialist required' : !route.isEnabled ? 'Route paused' :
      !truck.isEnabled ? 'Truck paused' :
      truck.capacity - truck.currentLoad < Math.ceil(bin.capacity * projected / 100) ? 'Insufficient capacity' : null;
    candidates.push({ vehicleId: truck.vehicleId, registration: truck.registrationNumber, eta, excluded });
  }
  candidates.sort((a, b) => a.eta - b.eta || a.vehicleId.localeCompare(b.vehicleId));
  const next = candidates.find(c => !c.excluded)?.eta ?? Infinity;
  const risk = trend.thresholdMinutes != null && trend.thresholdMinutes <= (Number.isFinite(next) ? next : 60);
  const priority = manual ? 0 : fill >= 100 ? 5 : fill >= 85 ? 4 :
    risk ? 3 : count >= 2 ? 2 : fill >= 50 ? 1 : 0;
  const reason = manual ? 'Specialist required' : priority === 3 && !Number.isFinite(next) ? '85% within an hour' : [
    'Monitoring', 'Routine pickup', 'Multiple reports', '85% before next pass', 'Pickup threshold reached', 'At capacity',
  ][priority];
  return { binId: bin.binId, trend, count, priority, reason, candidates, next, manual };
}

export function planDispatch(state, reports, now) {
  const bins = state.binsByCode;
  const queue = Object.values(bins).map(bin => assess(state, bin, reports, now));
  for (const row of queue) {
    const bin = bins[row.binId];
    if (!row.priority || !row.candidates.some(c => !c.excluded && c.vehicleId === bin.override?.vehicleId)) {
      delete bin.override;
    }
    row.pinned = Boolean(bin.override);
  }
  queue.sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.priority - a.priority ||
    b.count - a.count || a.next - b.next || a.binId.localeCompare(b.binId));
  const busy = new Map();
  for (const row of queue) {
    const bin = bins[row.binId];
    const available = row.candidates.find(c => !c.excluded && !busy.has(c.vehicleId) &&
      (!bin.override || bin.override.vehicleId === c.vehicleId));
    const owner = row.priority && available ? available.vehicleId : null;
    if (owner !== bin.owner || (owner && now >= bin.expires)) {
      bin.version = (bin.version || 0) + 1;
    }
    bin.owner = owner;
    bin.expires = owner ? now + 30000 : 0;
    if (owner) busy.set(owner, bin.binId);
    row.vehicleId = owner;
    row.version = bin.version || 0;
    row.eta = owner ? available.eta : null;
    row.status = row.manual ? 'Manual review' : owner ? 'Assigned' : row.priority ? 'Waiting' : 'Monitoring';
    delete row.next;
  }
  for (const row of queue) {
    for (const c of row.candidates) {
      if (!c.excluded && busy.has(c.vehicleId) && busy.get(c.vehicleId) !== row.binId) {
        c.reassignable = !bins[busy.get(c.vehicleId)].override;
        c.excluded = 'Serving ' + busy.get(c.vehicleId);
      }
    }
  }
  return queue;
}

export function completePickup(bin, truck, version, now) {
  if (!bin.owner || bin.owner !== truck.vehicleId || bin.version !== version || now >= bin.expires ||
      !truck.isEnabled || bin.wasteType === 'hazardous') return 0;
  const litres = Math.ceil(bin.capacity * bin.dynamicFillLevel / 100);
  if (!litres || litres > truck.capacity - truck.currentLoad) return 0;
  truck.currentLoad += litres;
  truck.totalCollections++;
  truck.currentFillLevel = Math.round(100 * truck.currentLoad / truck.capacity);
  bin.dynamicFillLevel = 0;
  bin.lastCollectedAt = new Date(now);
  bin.status = 'active';
  bin.readings = [{ at: now, fill: 0 }];
  delete bin.override;
  bin.owner = null;
  bin.version++;
  bin.expires = 0;
  return litres;
}
