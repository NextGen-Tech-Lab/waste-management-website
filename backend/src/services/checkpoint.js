export const metrics = {
  ticks: 0, writes: 0, batches: 0, bytes: 0, lastSave: null, projectionPending: false, idleStops: 0,
};

export function record(batch, count = 1) {
  metrics.bytes += Buffer.byteLength(JSON.stringify(batch));
  metrics.writes += count;
  metrics.batches++;
}

export function needsCheckpoint(previous, state, now) {
  if (!previous || now - previous.savedAt >= 30000 || previous.completedPickups !== state.completedPickups) return true;
  return Object.values(state.binsByCode).some(bin => {
    const old = previous.binsByCode[bin.binId];
    return old.version !== bin.version || old.status !== bin.status ||
      (old.dynamicFillLevel < 100 && bin.dynamicFillLevel >= 100);
  }) || state.trucks.some((truck,i) => truck.currentLoad !== previous.trucks[i].currentLoad);
}
