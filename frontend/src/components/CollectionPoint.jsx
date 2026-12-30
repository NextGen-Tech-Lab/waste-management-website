import { useState } from 'react';
import L from 'leaflet';
import { useAuth } from '../utils/useAuth';

function arrival(route, truck, code) {
  const length = route.path?.at(-1)?.distanceKm;
  const stop = route.stopDistances?.[route.binIds.indexOf(code)];
  if (!length || !Number.isFinite(stop) || !Number.isFinite(truck?.progressKm) ||
      truck.status !== 'active' || !(truck.speedKmh > 0)) return null;
  const forwardDistanceKm = (stop - truck.progressKm + length) % length;
  return { forwardDistanceKm, minutes: Math.max(1, Math.ceil(60 * forwardDistanceKm / truck.speedKmh)) };
}

export function collectionFor(snapshot, user) {
  const points = (snapshot?.bins || []).filter(bin => snapshot.routes.some(route => route.binIds.includes(bin.binId)));
  const address = typeof user?.address === 'string' ? user.address : user?.address?.street;
  const parts = (address || '').toLowerCase().split(',').map(part => part.trim());
  const saved = points.find(bin => bin.binId === user?.preferredBinId);
  const matches = points.filter(bin => {
    const street = bin.address?.street?.toLowerCase() || '';
    const area = street.replace(/ (bus stand|tank|market|junction|depot|high road|court|west|east)$/, '');
    return Boolean(street) && (parts.includes(street) || parts.includes(area));
  });
  const suggestion = matches.length === 1 ? matches[0] : null;
  const assignedBin = saved || suggestion || points[0];
  const candidates = (snapshot?.routes || []).filter(route => route.binIds.includes(assignedBin?.binId)).map(route => {
    const truck = snapshot.trucks.find(item => item.routeId === route.routeId);
    return { assignedRoute: route, assignedTruck: truck, eta: arrival(route, truck, assignedBin.binId) };
  });
  candidates.sort((a, b) => (a.eta?.minutes ?? Infinity) - (b.eta?.minutes ?? Infinity));
  const job = assignedBin?.dispatch;
  const selected = candidates.find(c => job?.vehicleId && c.assignedTruck?.vehicleId === job.vehicleId) || candidates[0];
  if (job && selected) {
    selected.eta = job.eta != null && selected.eta ? { ...selected.eta, minutes: Math.max(1, Math.ceil(job.eta)) } : null;
  }
  return { points, assignedBin, ...selected, label: saved ? 'Saved point' : suggestion ? 'Suggested from your address' : 'Preview · Choose a collection point' };
}

export default function CollectionPoint({ selection, onNearest }) {
  const { updateProfile, user } = useAuth();
  const { points, assignedBin, label } = selection;
  const [busy, setBusy] = useState(false);
  const [suggestedCode, setSuggestedCode] = useState(null);
  const [message, setMessage] = useState('');
  if (!assignedBin) return null;

  async function save(code) {
    setBusy(true);
    setMessage('');
    try {
      await updateProfile({ preferredBinId: code });
    } catch {
      setMessage('Could not save your collection point. Try again.');
    } finally {
      setBusy(false);
    }
  }

  function locate() {
    const unavailable = () => {
      setBusy(false);
      setMessage('Location unavailable. Choose a point from the list.');
    };
    if (!navigator.geolocation) return unavailable();
    setBusy(true);
    setMessage('');
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      const origin = L.latLng(coords.latitude, coords.longitude);
      const nearest = points.map(bin => ({
        bin, metres: origin.distanceTo([bin.location.latitude, bin.location.longitude]),
      })).sort((a, b) => a.metres - b.metres)[0];
      setSuggestedCode(nearest.bin.binId);
      onNearest(nearest);
      setBusy(false);
    }, unavailable, { timeout: 10000 });
  }

  return <div className="point-picker">
    {assignedBin.dispatch && <span>Pickup · {assignedBin.dispatch.status} · {assignedBin.fillLevel}% filled
      {assignedBin.fillLevel >= 85 ? ' · 85% reached' : assignedBin.dispatch.trend.thresholdMinutes != null ?
        ' · 85% in about ' + Math.ceil(assignedBin.dispatch.trend.thresholdMinutes) + ' min' : ' · Forecast pending'}</span>}
    <label>{label}
      <select aria-label="Collection point" value={assignedBin.binId} disabled={busy || user.role === 'admin'}
        onChange={e => save(e.target.value)}>
        {points.map(bin => <option key={bin.binId} value={bin.binId}>{bin.address.street} · {bin.wasteType}</option>)}
      </select>
    </label>
    {user.role === 'user' && user.preferredBinId !== assignedBin.binId &&
      <button disabled={busy} onClick={() => save(assignedBin.binId)}>Save this point</button>}
    {onNearest && <button disabled={busy} onClick={locate}>Find nearest point</button>}
    {suggestedCode && suggestedCode !== assignedBin.binId && user.role === 'user' &&
      <button disabled={busy} onClick={() => save(suggestedCode)}>Use nearest point</button>}
    {message && <span role="status">{message}</span>}
  </div>;
}
