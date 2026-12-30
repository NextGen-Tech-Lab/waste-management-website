import { useState } from 'react';
import apiClient from '../services/apiClient';

const time = value => value ? new Date(value).toLocaleTimeString() : '—';

export default function CloudStatus({ data, offline }) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState('');
  if (!data) return null;
  const { scoring, writes, bytes, batches, baseline, projectionPending } = data;
  const degraded = offline || projectionPending || scoring.source === 'Local fallback';
  async function probe() {
    setBusy(true);
    try {
      const { data: response } = await apiClient.put('/routes/logistics-live/scorer', { simulate: !scoring.simulate });
      setResult(response.source + ' · sample priority ' + response.score + '/100');
    } catch { setResult('Could not reach the API. Try again.'); }
    finally { setBusy(false); }
  }
  return <article className="admin-health-card" style={{ overflowWrap: 'anywhere' }}>
    <h3>Cloud status · {degraded ? 'Degraded' : 'Ready'}</h3>
    <p>{data.release} · {data.demo ? 'Local MongoDB and scoring service' : data.database}</p>
    <p>Application · {data.host} · Media · {data.media}</p>
    <p>Scoring · <strong>{scoring.source}</strong></p>
    <p>Pending · {scoring.pendingReports ?? '—'} scores · {scoring.pendingPhotos ?? '—'} photo uploads</p>
    <p>Last worker response · {time(scoring.lastSuccess)}</p>
    <p>Last fleet save · {time(data.lastSave)}{projectionPending && ' · derived updates pending'}</p>
    <details>
      <summary style={{ cursor: 'pointer' }}>Fleet usage since startup</summary>
      <p>{writes} document writes in {batches} batches · approximately {(bytes / 1024).toFixed(1)} KiB of write payload</p>
      <p>Previous 14-document schedule · {baseline} writes over {data.ticks} active ticks</p>
      <p>Idle pauses · {data.idleStops} · Scoring fallbacks · {scoring.failures}</p>
    </details>
    {data.demo && <div style={{ marginTop: 12 }}>
      <button type="button" disabled={busy || offline} onClick={probe}
        style={{ background: '#195638', borderRadius: 8, border: 0, color: 'white', padding: '12px 16px', cursor: 'pointer' }}>
        {busy ? 'Testing…' : scoring.simulate ? 'Restore scorer' : 'Simulate scorer timeout'}
      </button>
      <p role="status">{result}</p>
    </div>}
  </article>;
}
