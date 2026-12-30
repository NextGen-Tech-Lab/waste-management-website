import { watchFleet } from '../services/routeService';
import CollectionPoint, { collectionFor } from '../components/CollectionPoint.jsx';
import RoadTruckMarker from '../components/RoadTruckMarker.jsx';
import { useEffect, useMemo, useState } from 'react';
import { MapContainer, Marker, Polyline, Popup, TileLayer, Tooltip } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useAuth } from '../utils/useAuth.js';
import routeService from '../services/routeService.js';
import './VehicleTracking.css';

const DEFAULT_CENTER = [13.0827, 80.2707];

const createTruckIcon = (label) =>
  L.divIcon({
    className: 'tracking-truck-icon-wrap',
    html: `<div class="tracking-marker tracking-marker--truck"><span class="tracking-marker-emoji">🚛</span><span class="tracking-marker-label">${label}</span></div>`,
    iconSize: [50, 50],
    iconAnchor: [25, 44],
    popupAnchor: [0, -36],
  });

const createBinIcon = (level) => {
  const fill = Math.max(0, Math.min(100, Number(level) || 0));
  const tone = fill >= 80 ? '#b42318' : fill >= 50 ? '#cc6f00' : '#137333';

  return L.divIcon({
    className: 'tracking-bin-icon-wrap',
    html: `<div class="tracking-marker tracking-marker--bin" style="border-color:${tone};"><span class="tracking-marker-emoji">🗑️</span><span class="tracking-marker-badge" style="background:${tone};">${fill}%</span></div>`,
    iconSize: [44, 44],
    iconAnchor: [22, 38],
    popupAnchor: [0, -30],
  });
};

const createFacilityIcon = () =>
  L.divIcon({
    className: 'tracking-facility-icon-wrap',
    html: '<div class="tracking-marker tracking-marker--facility"><span class="tracking-marker-emoji">🏭</span><span class="tracking-marker-label">MRF</span></div>',
    iconSize: [56, 56],
    iconAnchor: [28, 48],
    popupAnchor: [0, -40],
  });

const VehicleTracking = () => {
  const { user } = useAuth();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [liveSnapshot, setLiveSnapshot] = useState(null);

  useEffect(() => {
    if (!user) {
      return;
    }

    let isCancelled = false;

    const fetchLive = async () => {
      try {
        const data = await routeService.getLogisticsLiveData('chennai');
        if (!isCancelled) {
          setLiveSnapshot(data);
          setError('');
        }
      } catch {
        if (!isCancelled) {
          setError('Unable to load live route tracking. Please check backend.');
        }
      } finally {
        if (!isCancelled) {
          setLoading(false);
        }
      }
    };

    const stop = watchFleet(fetchLive);
    return () => { isCancelled = true; stop(); };
  }, [user]);

  const selection = collectionFor(liveSnapshot, user);
  const { assignedRoute, assignedTruck, assignedBin, eta } = selection;
  const routeBins = selection.points.filter(bin => assignedRoute?.binIds.includes(bin.binId));

  const routeLine = useMemo(() => {
    if (!assignedRoute?.path?.length) {
      return [];
    }

    return assignedRoute.path.map((point) => [point.latitude, point.longitude]);
  }, [assignedRoute]);

  if (!user) {
    return (
      <div className="tracking-page">
        <div className="tracking-loading">Redirecting to login...</div>
      </div>
    );
  }

  return (
    <main className="tracking-page">
      <section className="tracking-hero">
        <p className="tracking-hero-label">Citizen Route Tracking</p>
        <h1>Collection route simulation</h1>
        <p>
          The map shows a route preview until a truck is assigned. Pickup estimates follow the road route.
        </p>
      </section>

      {error && <p className="tracking-error">{error}</p>}

      {loading ? (
        <div className="tracking-loading">Loading route telemetry...</div>
      ) : (
        <section className="tracking-grid">
          <article className="tracking-card tracking-map-card">
            <CollectionPoint selection={selection} />
            <h2>{assignedRoute ? `${assignedRoute.routeName} (${assignedRoute.routeId})` : 'Assigned Route'}</h2>
            <p className="tracking-subtitle">Material Recovery Facility, route path, all assigned bins, and live truck telemetry.</p>

            <div className="tracking-map-wrap">
              <MapContainer key={assignedRoute?.routeId} bounds={routeLine.length ? routeLine : undefined} boundsOptions={{ padding: [34, 34] }} center={routeLine.length ? undefined : DEFAULT_CENTER} zoom={routeLine.length ? undefined : 13} style={{ height: '100%', width: '100%' }}>
                <TileLayer
                  attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                  url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                />

                {liveSnapshot?.facility && (
                  <Marker
                    position={[liveSnapshot.facility.latitude, liveSnapshot.facility.longitude]}
                    icon={createFacilityIcon()}
                  >
                    <Tooltip direction="top" offset={[0, -32]} permanent>
                      Waste Collection Facility (MRF)
                    </Tooltip>
                    <Popup>
                      <strong>Material Recovery Facility</strong><br />
                      {liveSnapshot.facility.name}
                    </Popup>
                  </Marker>
                )}

                {routeLine.length > 1 && (
                  <Polyline positions={routeLine} pathOptions={{ color: '#0f7c21', weight: 6, opacity: 0.85 }} />
                )}

                {routeBins.map((bin) => (
                  <Marker
                    key={bin.binId}
                    position={[bin.location.latitude, bin.location.longitude]}
                    icon={createBinIcon(bin.fillLevel)}
                  >
                    <Tooltip direction="top" offset={[0, -24]} permanent>
                      {bin.binId}
                    </Tooltip>
                    <Popup>
                      <strong>Dustbin:</strong> {bin.binId}<br />
                      <strong>Area:</strong> {bin.address?.street || 'N/A'}<br />
                      <strong>Fill Level:</strong> {bin.fillLevel}%
                    </Popup>
                  </Marker>
                ))}

                {assignedTruck?.currentLocation && (
                  <RoadTruckMarker
                    truck={assignedTruck} route={assignedRoute} updatedAt={liveSnapshot.updatedAt}
                    icon={createTruckIcon(assignedTruck.registrationNumber)}
                  >
                    <Tooltip direction="right" offset={[10, -6]} permanent>
                      {assignedTruck.registrationNumber}
                    </Tooltip>
                    <Popup>
                      <strong>Truck:</strong> {assignedTruck.registrationNumber}<br />
                      <strong>Driver:</strong> {assignedTruck.driverName}<br />
                      <strong>Mobile:</strong> {assignedTruck.driverContact || 'Not available'}<br />
                      <strong>Speed:</strong> {assignedTruck.speedKmh} km/h
                    </Popup>
                  </RoadTruckMarker>
                )}
              </MapContainer>
            </div>
          </article>

          <article className="tracking-card tracking-info-card">
            <h2>Route Details</h2>
            <div className="tracking-meta-row"><span>Driver</span><b>{assignedTruck?.driverName || 'Not available'}</b></div>
            <div className="tracking-meta-row"><span>Mobile</span><b>{assignedTruck?.driverContact || 'Not available'}</b></div>
            <div className="tracking-meta-row"><span>Route vehicle</span><b>{assignedTruck?.registrationNumber || 'Not assigned'}</b></div>
            <div className="tracking-meta-row"><span>My Bin</span><b>{assignedBin?.binId || 'Not mapped'}</b></div>
            <div className="tracking-meta-row"><span>Truck Speed</span><b>{assignedTruck && !error ? assignedTruck.speedKmh + ' km/h' : 'Unavailable'}</b></div>
            <div className="tracking-meta-row"><span>Pickup ETA</span><b>{error ? 'Offline' : eta ? `${eta.minutes} min` : assignedTruck?.status === 'paused' ? 'Paused' : 'Unavailable'}</b></div>
            <div className="tracking-meta-row"><span>Distance Ahead on Route</span><b>{eta && !error ? `${eta.forwardDistanceKm.toFixed(2)} km` : 'N/A'}</b></div>
            <p className="tracking-note">
              ETA uses forward route distance on the closed loop, so if the truck moves away from your bin first,
              it includes the remaining loop distance before returning.
            </p>
          </article>

          <article className="tracking-card tracking-bins-card">
            <h2>Bins On My Route</h2>
            <div className="tracking-bin-list">
              {routeBins.map((bin) => (
                <div key={bin.binId} className="tracking-bin-row">
                  <b>{bin.binId}</b>
                  <span>{bin.address?.street || 'N/A'}</span>
                  <span>{bin.fillLevel}%</span>
                </div>
              ))}
              {!routeBins.length && <p className="tracking-empty">No bins assigned on this route yet.</p>}
            </div>
          </article>
        </section>
      )}
    </main>
  );
};

export default VehicleTracking;
