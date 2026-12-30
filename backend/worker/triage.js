import { rules, score, signature } from '../src/services/triageRules.js';

export default {
  async fetch(request, env) {
    const timestamp = request.headers.get('x-time');
    const body = await request.text();
    if (request.method !== 'POST' || !env.SCORER_SECRET || !Number.isFinite(Number(timestamp)) ||
        Math.abs(Date.now() - Number(timestamp)) > 60000 ||
        request.headers.get('x-signature') !== await signature(env.SCORER_SECRET, timestamp, body)) {
      return new Response(null, { status: 403 });
    }
    const input = JSON.parse(body);
    if (input.rules !== rules) return new Response(null, { status: 409 });
    return Response.json(score(input));
  },
};
