import http from 'node:http';
import worker from './triage.js';

if (!process.env.SCORER_SECRET) throw Error('Set SCORER_SECRET for the local scorer');
http.createServer(async (req, res) => {
  try {
    let body = '';
    for await (const part of req) body += part;
    const response = await worker.fetch(new Request('http://localhost/', {
      method: req.method, headers: req.headers, body,
    }), process.env);
    res.writeHead(response.status, { 'Content-Type': 'application/json' });
    res.end(await response.text());
  } catch { res.writeHead(400).end(); }
}).listen(5091, '127.0.0.1');
