import Complaint from '../models/Complaint.js';
import { inputs, score, signature, rules } from './triageRules.js';

export const scoring = { source: 'Waiting for reports', lastSuccess: null, failures: 0, simulate: false };
export async function recommend(report) {
  const input = inputs(report);
  const { SCORER_URL, SCORER_SECRET } = process.env;
  if (SCORER_URL && SCORER_SECRET) {
    try {
      const body = JSON.stringify(input);
      const timestamp = String(Date.now());
      const signal = AbortSignal.timeout(2000);
      if (scoring.simulate) await new Promise((_, reject) =>
        signal.addEventListener('abort', () => reject(signal.reason), { once: true }));
      const response = await fetch(SCORER_URL, {
        method: 'POST', signal, redirect: 'error', body,
        headers: { 'content-type': 'application/json', 'x-time': timestamp,
          'x-signature': await signature(SCORER_SECRET, timestamp, body) },
      });
      if (!response.ok) throw Error('Scorer unavailable');
      const result = await response.json();
      if (result.event !== input.event || result.rules !== rules || !Number.isFinite(result.score) ||
          result.score < 0 || result.score > 100 || !Array.isArray(result.reasons) ||
          !result.reasons.every(r => typeof r === 'string')) throw Error('Invalid recommendation');
      scoring.lastSuccess = new Date();
      scoring.source = 'Worker';
      return { event: input.event, rules, score: result.score, reasons: result.reasons, source: 'Worker' };
    } catch { scoring.failures++; }
  }
  scoring.source = SCORER_URL ? 'Local fallback' : 'Local rules';
  return { ...score(input), source: scoring.source };
}

// A receipt is durable before scoring starts. Compare the event and pending state
// again when saving so a late answer cannot replace a completed recommendation.
export async function processReport(report) {
  const result = await recommend(report);
  await Complaint.updateOne({ _id: report._id, 'triage.state': 'pending', 'triage.event': result.event },
    { $set: { triage: { ...result, state: 'ready', at: new Date() } } });
}

let running;
export function recoverReports() {
  if (!running) running = Complaint.find({ 'triage.state': 'pending' })
    .select('complaintId subject description category severity').limit(5).lean()
    .then(rows => Promise.all(rows.map(processReport)))
    .catch(err => console.error('Pending triage:', err.message))
    .finally(() => { running = null; });
  return running;
}
