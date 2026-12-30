import { useEffect, useState } from 'react';
import { Alert, Button, Stack } from '@mui/material';
import { useAuth } from '../utils/useAuth';
import { list, remove, sync } from '../services/outbox';

export function SyncComplaints() {
  const { user, loading } = useAuth();
  const id = user?.id || user?._id;
  useEffect(() => {
    if (!id || loading) return;
    const retry = () => {
      if (!document.hidden) sync(id).catch(() => {});
    };
    retry();
    window.addEventListener('online', retry);
    document.addEventListener('visibilitychange', retry);
    const timer = setInterval(retry, 60000);
    return () => {
      clearInterval(timer);
      window.removeEventListener('online', retry);
      document.removeEventListener('visibilitychange', retry);
    };
  }, [id, loading]);
  return null;
}

export default function ComplaintOutbox({ accountId, restore, refresh }) {
  const [rows, setRows] = useState([]);
  const [receipt, setReceipt] = useState('');
  const [online, setOnline] = useState(navigator.onLine);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!accountId) return;
    let current = true;
    const update = () => {
      setOnline(navigator.onLine);
      list(accountId).then(items => { if (current) setRows(items); })
        .catch(() => setError('Device storage unavailable. Enable site storage to queue complaints.'));
    };
    const received = e => {
      if (accountId !== e.detail.accountId) return;
      setReceipt(e.detail.receipt);
      refresh();
    };
    update();
    const events = ['online', 'offline', 'outbox-change'];
    events.forEach(name => window.addEventListener(name, update));
    window.addEventListener('complaint-receipt', received);
    return () => {
      current = false;
      events.forEach(name => window.removeEventListener(name, update));
      window.removeEventListener('complaint-receipt', received);
    };
  }, [accountId]);
  async function retry() {
    setBusy(true);
    try { await sync(accountId, true); }
    catch { setError('Could not access saved reports. Try again.'); }
    finally { setBusy(false); }
  }
  return <Stack spacing={1} sx={{ mb: 2, overflowWrap: 'anywhere' }}>
    {!online && <Alert severity="info">Offline · Submitted reports stay on this device until you reconnect.</Alert>}
    {error && <Alert severity="error">{error}</Alert>}
    {receipt && <Alert severity="success" onClose={() => setReceipt('')}>Receipt · {receipt}</Alert>}
    {rows.filter(r => r.accountId === accountId).map(row => <Alert key={row.id} severity={row.error ? 'warning' : 'info'}>
      <strong>{row.state} · {row.payload.subject || 'Untitled complaint'}</strong>
      {row.receipt && <div>Receipt · {row.receipt}</div>}
      {row.error && <div>{row.error}</div>}
      <div>
        {row.state === 'Draft' || row.state === 'Needs review' ?
          <Button onClick={() => restore(row)}>Edit</Button> :
          <Button disabled={!online || busy} onClick={retry}>{busy ? 'Syncing…' : 'Sync'}</Button>}
        <Button color="error" disabled={busy} onClick={() => {
          if (confirm('Remove this local copy and any unsent photos? Received reports will remain on file.')) {
            remove(row).catch(() => setError('Could not remove this entry.'));
          }
        }}>Remove</Button>
      </div>
    </Alert>)}
  </Stack>;
}
