import apiClient from './apiClient';

export function submissionId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2, '0')).join('');
}

let opening;
function database() {
  if (!opening) opening = new Promise((resolve, reject) => {
    const request = indexedDB.open('eco-complaints', 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('outbox', { keyPath: ['accountId', 'id'] }).createIndex('owner', 'accountId');
    };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
  return opening;
}

async function transact(action, mode = 'readwrite') {
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('outbox', mode);
    const req = action(tx.objectStore('outbox'));
    tx.oncomplete = () => {
      resolve(req.result);
      if (mode === 'readwrite') window.dispatchEvent(new Event('outbox-change'));
    };
    tx.onabort = () => reject(tx.error);
  });
}

export const list = id => transact(store => store.index('owner').getAll(id), 'readonly');
export const remove = row => transact(store => store.delete([row.accountId, row.id]));
export const save = row => transact(store => store.put(row));

export async function enqueue(accountId, payload, draftId) {
  const id = submissionId();
  await transact(store => {
    if (draftId) store.delete([accountId, draftId]);
    return store.add({ accountId, id, payload, state: 'Queued', created: Date.now() });
  });
}

const active = new Map();
async function drain(accountId, manual) {
  if (!navigator.onLine) return;
  for (const row of await list(accountId)) {
    if (!row.payload || row.state === 'Draft' || (!manual && row.state === 'Needs review')) continue;
    const owner = JSON.parse(localStorage.getItem('user') || '{}');
    if ((owner?.id || owner?._id) !== accountId) return;
    let result;
    try {
      const { data } = await apiClient.post('/complaints', {
        ...row.payload, accountId, submissionId: row.id,
      }, { timeout: 15000 });
      result = { state: data.complaint.evidencePending ? 'Photos pending' : 'Received',
        receipt: data.complaint.complaintId, error: null };
    } catch (error) {
      const status = error.response?.status;
      result = status && status < 500 && ![401, 408, 429].includes(status) ?
        { state: 'Needs review', error: error.response.data?.message || 'Check this request.' } :
        { state: row.receipt ? 'Photos pending' : 'Retry pending', error: 'Reconnect or select Sync.' };
    }
    // Do not resurrect a deleted entry or downgrade a receipt from another tab.
    await transact(store => {
      const read = store.get([accountId, row.id]);
      read.onsuccess = () => {
        const current = read.result;
        if (!current?.payload || (current.receipt && !result.receipt)) return;
        if (result.state === 'Received') store.delete([accountId, row.id]);
        else store.put({ ...current, ...result });
      };
      return read;
    });
    if (result.receipt) window.dispatchEvent(new CustomEvent('complaint-receipt', {
      detail: { accountId, receipt: result.receipt },
    }));
  }
}

export function sync(accountId, manual = false) {
  if (!active.has(accountId)) {
    active.set(accountId, drain(accountId, manual).finally(() => active.delete(accountId)));
  }
  return active.get(accountId);
}
