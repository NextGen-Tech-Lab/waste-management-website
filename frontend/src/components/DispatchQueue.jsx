import { useState } from 'react';
import routeService from '../services/routeService';
import './DispatchQueue.css';

const time = value => value == null ? 'Unknown' : value <= 0 ? 'Now' : Math.ceil(value) + ' min';

function Decision({ row, bin, update }) {
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  async function assign(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    setBusy(true);
    try {
      update(await routeService.dispatch({ ...data, binId: row.binId, version: row.version }));
      form.reset();
      setMessage('Dispatch updated');
    } catch (error) {
      setMessage(error.response?.data?.message || 'Could not update dispatch');
    } finally { setBusy(false); }
  }
  const owner = row.candidates.find(c => c.vehicleId === row.vehicleId);
  return <details className="dispatch-row">
    <summary>
      <span><strong>{bin.address.street}</strong><small>{bin.binId} · {bin.wasteType}</small></span>
      <span><strong>{bin.fillLevel}% filled</strong><small>{row.trend.rate ? '+' + row.trend.rate.toFixed(1) + ' pp/min' : 'No rising trend'}</small></span>
      <span><strong>{bin.fillLevel >= 85 ? '85% reached' : 'To 85% · ' + time(row.trend.thresholdMinutes)}</strong>
        <small>To 100% · {bin.fillLevel >= 100 ? 'Now' : time(row.trend.overflowMinutes)}</small></span>
      <span><strong className={row.priority >= 3 || row.manual ? 'dispatch-alert' : ''}>{row.status}</strong><small>{row.reason}</small></span>
      <span><strong>{owner?.registration || 'Unassigned'}</strong><small>{owner ? (row.pinned ? 'Manual' : 'ETA') + ' · ' + time(row.eta) : 'View details'}</small></span>
    </summary>
    <div className="dispatch-detail">
      <p>Assignment v{row.version} · {row.count} distinct reporters since pickup in the last 24 hours</p>
      {row.candidates.map(c => <p key={c.vehicleId}>{c.registration} · {c.excluded || (c === owner ? 'Assigned' : 'Available')}
        {(!c.excluded || c.excluded.startsWith('Serving')) && ' · ' + time(c.eta)}</p>)}
      {!!row.priority && row.candidates.some(c => !c.excluded || c.reassignable) && <form onSubmit={assign}>
        <select name="vehicleId" aria-label="Dispatch truck" required={!row.pinned} key={row.version}>
          <option value="">{row.pinned ? 'Restore automatic selection' : 'Choose truck'}</option>
          {row.candidates.filter(c => !c.excluded || c.reassignable).map(c => <option key={c.vehicleId} value={c.vehicleId}>{c.registration}{c.reassignable ? ' · move from ' + c.excluded.slice(8) : ''}</option>)}
        </select>
        <input required maxLength={200} aria-label="Reason for override" placeholder="Reason for override" name="reason" />
        <button disabled={busy}>Update dispatch</button>
      </form>}
      {message && <p role="status">{message}</p>}
    </div>
  </details>;
}

export default function DispatchQueue({ snapshot, update }) {
  const rows = snapshot.dispatch;
  if (!rows) return null;
  const count = status => rows.filter(row => row.status === status).length;
  return <details className="fleet-dispatch">
    <summary>Predictive dispatch <span>{count('Assigned')} assigned · {count('Waiting')} waiting · {count('Manual review')} for review</span></summary>
    <p>Chennai simulation · Estimated fill growth in percentage points per minute. Select a stop to review truck availability and assignments.</p>
    {rows.map(row => <Decision key={row.binId} row={row} bin={snapshot.bins.find(b => b.binId === row.binId)} update={update} />)}
  </details>;
}
