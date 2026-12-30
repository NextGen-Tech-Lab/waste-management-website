export const rules = 'municipal-1';

export function inputs(report) {
  const text = (report.subject + ' ' + report.description).toLowerCase();
  return {
    event: report.complaintId, rules, category: report.category, severity: report.severity,
    hazard: /\b(toxic|chemical|fire|hazardous|medical waste)\b/.test(text),
    obstruction: /\b(blocked|overflowing|leaking)\b/.test(text),
  };
}

export function score(input) {
  const reasons = [input.severity + ' severity'];
  let value = { low: 15, medium: 35, high: 65, critical: 90 }[input.severity];
  if (input.category === 'overflowing_bin' || input.obstruction) {
    value += 20;
    reasons.push('Possible obstruction or overflow');
  }
  if (input.hazard) {
    value = Math.max(95, value);
    reasons.push('Possible hazard · specialist review');
  }
  return { event: input.event, rules, score: Math.min(value, 100), reasons };
}

export async function signature(secret, timestamp, body) {
  const encode = s => new TextEncoder().encode(s);
  const key = await crypto.subtle.importKey('raw', encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const bytes = await crypto.subtle.sign('HMAC', key, encode(timestamp + '.' + body));
  return btoa(String.fromCharCode(...new Uint8Array(bytes)));
}
