import { watchFleet } from '../services/routeService';
import CollectionPoint, { collectionFor } from '../components/CollectionPoint.jsx';
import CitizenContact from '../components/CitizenContact.jsx';
import AccountProfile from '../components/AccountProfile.jsx';
import RoadTruckMarker from '../components/RoadTruckMarker.jsx';
import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../utils/useAuth';
import routeService from '../services/routeService.js';
import complaintService from '../services/complaintService.js';
import { MapContainer, Marker, Polyline, Popup, TileLayer } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import './UserDashboard.css';

const formatAddress = (addr) => {
  if (!addr) return '';
  if (typeof addr === 'string') return addr.trim();
  if (typeof addr === 'object') {
    const parts = [
      addr.street,
      addr.city,
      addr.state,
      addr.zipcode,
      addr.country,
    ]
      .map((p) => (typeof p === 'string' ? p.trim() : ''))
      .filter(Boolean);
    return parts.join(', ');
  }
  return '';
};

const createCitizenTruckIcon = () =>
  L.divIcon({
    className: 'citizen-route-truck-wrap',
    html: '<div class="citizen-route-truck">🚛</div>',
    iconSize: [36, 36],
    iconAnchor: [18, 30],
    popupAnchor: [0, -24],
  });

const createCitizenBinIcon = () =>
  L.divIcon({
    className: 'citizen-route-bin-wrap',
    html: '<div class="citizen-route-bin">🗑️</div>',
    iconSize: [32, 32],
    iconAnchor: [16, 28],
    popupAnchor: [0, -22],
  });

const formatTimeAgo = (value) => {
  if (!value) {
    return 'Just now';
  }

  const timestamp = new Date(value).getTime();
  if (Number.isNaN(timestamp)) {
    return 'Just now';
  }

  const diffMs = Date.now() - timestamp;
  const minutes = Math.floor(diffMs / (1000 * 60));
  if (minutes < 1) {
    return 'Just now';
  }
  if (minutes < 60) {
    return `${minutes} min ago`;
  }

  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    return `${hours} hour${hours > 1 ? 's' : ''} ago`;
  }

  const days = Math.floor(hours / 24);
  return `${days} day${days > 1 ? 's' : ''} ago`;
};

const UserDashboard = () => {
  const navigate = useNavigate();
  const { user, logout } = useAuth();

  const [error, setError] = useState(null);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [profile, setProfile] = useState(null);
  const [liveRouteData, setLiveRouteData] = useState(null);
  const [complaints, setComplaints] = useState([]);
  const [complaintsReady, setComplaintsReady] = useState(false);

  useEffect(() => {
    if (!user) {
      return;
    }

    const formattedAddress = formatAddress(user?.address);

    const hydratedProfile = {
      name: user?.name || 'Citizen',
      email: user?.email || 'Unavailable',
      phone: user?.phone || '',
      address: formattedAddress || '',
      citizenId: user?.userId || user?._id || user?.id,
    };

    setProfile(hydratedProfile);
  }, [user]);

  useEffect(() => {
    if (!user) {
      return;
    }

    let isCancelled = false;

    const fetchComplaints = async () => {
      try {
        const response = await complaintService.getComplaints();
        const complaintList = Array.isArray(response)
          ? response
          : Array.isArray(response?.complaints)
          ? response.complaints
          : [];

        if (!isCancelled) {
          setComplaints(complaintList);
          setComplaintsReady(true);
        }
      } catch {
        if (!isCancelled) {
          setComplaintsReady(false);
        }
      }
    };

    fetchComplaints();
    const refresh = setInterval(fetchComplaints, 30000);

    return () => {
      clearInterval(refresh);
      isCancelled = true;
    };
  }, [user]);

  useEffect(() => {
    if (!user) {
      return;
    }

    let isCancelled = false;

    const fetchLiveRoute = async () => {
      try {
        const snapshot = await routeService.getLogisticsLiveData('chennai');
        if (!isCancelled) {
          setLiveRouteData(snapshot);
          setError(null);
        }
      } catch {
        if (!isCancelled) {
          setError('Unable to load your live route details right now.');
        }
      }
    };

    const stop = watchFleet(fetchLiveRoute);
    return () => { isCancelled = true; stop(); };
  }, [user]);

  const firstName = useMemo(() => {
    if (!profile?.name) {
      return 'Citizen';
    }
    return profile.name.split(' ')[0];
  }, [profile]);

  const stats = useMemo(
    () => ({
      complaintsSubmitted: complaints.length,
      openComplaints: complaints.filter((complaint) => ['pending', 'accepted'].includes(complaint?.status)).length,
      resolvedComplaints: complaints.filter((complaint) => complaint?.status === 'fixed').length,
    }),
    [complaints]
  );

  const selection = collectionFor(liveRouteData, user);
  const { assignedRoute, assignedTruck, assignedBin, eta: routeEta } = selection;
  const [nearest, setNearest] = useState(null);
  const etaLabel = error ? 'Unavailable' : routeEta ? routeEta.minutes + ' min' : assignedTruck?.status === 'paused' ? 'Paused' : 'Unavailable';

  const assignedRouteLine = useMemo(() => {
    if (!assignedRoute?.path?.length) {
      return [];
    }

    return assignedRoute.path.map((point) => [point.latitude, point.longitude]);
  }, [assignedRoute]);

  const activities = useMemo(
    () =>
      complaints.slice(0, 5).map((complaint) => {
        const isResolved = complaint?.status === 'fixed';
        const isOpen = ['pending', 'accepted'].includes(complaint?.status);
        const activityStatus = isResolved ? 'success' : isOpen ? 'info' : 'reward';

        return {
          id: complaint?._id || complaint?.complaintId,
          status: activityStatus,
          title: isResolved ? 'Complaint Resolved' : isOpen ? 'Complaint In Progress' : 'Complaint Updated',
          desc: `${complaint?.subject || 'Complaint'}${complaint?.category ? ` (${complaint.category.replace('_', ' ')})` : ''}`,
          time: formatTimeAgo(complaint?.updatedAt || complaint?.createdAt),
        };
      }),
    [complaints]
  );

  const handleNavigate = (path) => {
    navigate(path);
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  if (!user) {
    return (
      <div className="loading-overlay">
        <div className="spinner" />
        <p>Redirecting to login...</p>
      </div>
    );
  }

  return (
    <main className="dashboard-container">
      <section className="welcome-hero">
        <div className="dashboard-content">
          <h1>Hello, {firstName}!</h1>
          <p>
            {assignedBin ? <>{assignedBin.address.street} · {assignedBin.fillLevel}% full · {assignedBin.lastCollectedAt
              ? 'Last simulated pickup ' + new Date(assignedBin.lastCollectedAt).toLocaleString('en-IN')
              : 'No pickup recorded yet'}</> : 'Collection updates'}
          </p>
        </div>
      </section>

      <div className="dashboard-content">
        {error && (
          <div className="error-banner">
            <span className="error-icon">!</span>
            <div className="error-content">
              <p className="error-title">Unable to sync latest data</p>
              <p className="error-message">{error}</p>
            </div>

          </div>
        )}

        <div className="dashboard-grid">
          <aside className="left-column">
            <div className="card profile-card">
              <div className="profile-header">
                <div className="profile-avatar">
                  {user?.profilePicture ? <img className="account-photo" src={user.profilePicture} alt="" /> : <span className="avatar-icon">{profile?.name ? profile.name.charAt(0).toUpperCase() : 'C'}</span>}
                </div>
                <div className="profile-meta">
                  <h2>{profile?.name}</h2>
                  <p className="citizen-id">Citizen ID: {profile?.citizenId}</p>
                </div>
              </div>

              <div className="profile-details">
                <div className="detail-item">
                  <span className="detail-icon">@</span>
                  <div>
                    <label>Email Address</label>
                    <p>{profile?.email}</p>
                  </div>
                </div>
                <div className="detail-item">
                  <span className="detail-icon">T</span>
                  <div>
                    <label>Phone</label>
                    <p>{profile?.phone || 'Not provided'}</p>
                  </div>
                </div>
                <div className="detail-item">
                  <span className="detail-icon">L</span>
                  <div>
                    <label>Address</label>
                    <p>{profile?.address || 'Not provided'}</p>
                  </div>
                </div>
              </div>

              <button className="btn-edit" onClick={() => setIsEditModalOpen(true)} aria-label="Edit profile information">
                Edit Profile
              </button>
            </div>

            <div className="card status-card">
              <div className="status-header">
                <h3>Route Status</h3>
                <span className="status-badge">{error ? 'Offline' : assignedTruck?.status === 'paused' ? 'Paused' : assignedTruck ? 'Simulated' : 'Waiting'}</span>
              </div>
              <div className="status-content">
                <p className="vehicle-id">{assignedBin?.dispatch?.vehicleId ? 'Collection vehicle' : 'Route preview'} {assignedTruck?.registrationNumber || 'Loading...'}</p>
                <p className="status-eta">Pickup ETA: {etaLabel}</p>
              </div>
              <div className="status-driver-panel">
                <p><strong>Driver:</strong> {assignedTruck?.driverName || 'Not assigned'}</p>
                <p><strong>Mobile:</strong> {assignedTruck?.driverContact || 'Not available'}</p>
                <p><strong>Your Bin:</strong> {assignedBin?.binId || 'Not mapped yet'}</p>
              </div>
              <div className="progress-container">
                <p className="status-location">
                  {routeEta && !error ? routeEta.forwardDistanceKm.toFixed(2) + ' km ahead on the route' : etaLabel}
                </p>
              </div>
            </div>
          </aside>

          <section className="main-column">
            <div className="card citizen-route-card">
              <h3 className="card-title">Collection route · Simulation</h3>
              <CollectionPoint selection={selection} onNearest={setNearest} />
              {nearest && <p role="status">Nearest mapped point · {nearest.bin.address.street} · {Math.round(nearest.metres)} m in a straight line</p>}
              {assignedRoute && assignedTruck ? (
                <>
                  <p className="citizen-route-caption">
                    Following {assignedRoute.routeName} ({assignedRoute.routeId})
                  </p>
                  <div className="citizen-route-map-wrap">
                    <MapContainer key={assignedRoute.routeId + assignedBin.binId} bounds={assignedRouteLine} boundsOptions={{ padding: [24, 24] }} style={{ height: '100%', width: '100%' }}>
                      <TileLayer
                        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                      />
                      {assignedRouteLine.length > 1 && (
                        <Polyline positions={assignedRouteLine} pathOptions={{ color: '#0f7c21', weight: 6, opacity: 0.85 }} />
                      )}
                      <RoadTruckMarker
                        truck={assignedTruck} route={assignedRoute} updatedAt={liveRouteData.updatedAt}
                        icon={createCitizenTruckIcon()}
                      >
                        <Popup>
                          <strong>{assignedTruck.registrationNumber}</strong><br />
                          Driver: {assignedTruck.driverName}<br />
                          Mobile: {assignedTruck.driverContact || 'Not available'}<br />
                          ETA to your bin: {etaLabel}
                        </Popup>
                      </RoadTruckMarker>
                      {assignedBin?.location && (
                        <Marker position={[assignedBin.location.latitude, assignedBin.location.longitude]} icon={createCitizenBinIcon()}>
                          <Popup>
                            <strong>Your Bin:</strong> {assignedBin.binId}<br />
                            Area: {assignedBin.address?.street || 'N/A'}
                          </Popup>
                        </Marker>
                      )}
                    </MapContainer>
                  </div>
                </>
              ) : (
                <p className="citizen-route-caption">{error || 'Loading collection points…'}</p>
              )}
            </div>

            <div className="card citizen-actions">
              <h3 className="card-title">Quick Actions</h3>
              <div className="actions-grid">
                <button className="action-card" onClick={() => handleNavigate('/user/bins')}>
                  <span className="action-icon">📍</span>
                  <span className="action-label">Locate Bins</span>
                  <span className="action-desc">Find nearby disposal points</span>
                </button>
                <button className="action-card" onClick={() => handleNavigate('/user/tracking')}>
                  <span className="action-icon">🚚</span>
                  <span className="action-label">Track Vehicle</span>
                  <span className="action-desc">Follow the simulated truck</span>
                </button>
                <button className="action-card" onClick={() => navigate('/user/complaints', { state: { createComplaint: true } })}>
                  <span className="action-icon">❗</span>
                  <span className="action-label">Lodge Complaint</span>
                  <span className="action-desc">Report littering or spills</span>
                </button>
                <button className="action-card" onClick={() => handleNavigate('/education')}>
                  <span className="action-icon">📘</span>
                  <span className="action-label">Waste Education</span>
                  <span className="action-desc">Sorting and recycling guide</span>
                </button>
              </div>
            </div>

            <div className="metrics-grid">
              <div className="metric-card">
                <p className="metric-label">Complaints</p>
                <p className="metric-value">{complaintsReady ? stats.complaintsSubmitted : '—'}</p>
                <p className="metric-sublabel">Total</p>
              </div>
              <div className="metric-card metric-card--alert">
                <p className="metric-label">Open Issues</p>
                <p className="metric-value">{complaintsReady ? stats.openComplaints : '—'}</p>
                <p className="metric-sublabel">Action Req</p>
              </div>
              <div className="metric-card">
                <p className="metric-label">Resolved</p>
                <p className="metric-value">{complaintsReady ? stats.resolvedComplaints : '—'}</p>
                <p className="metric-sublabel">Completed</p>
              </div>
              <div className="metric-card">
                <p className="metric-label">Nearest Bin</p>
                <p className="metric-value">{nearest ? Math.round(nearest.metres) + ' m' : '—'}</p>
                <p className="metric-sublabel">{nearest ? nearest.bin.address.street : 'Use Find nearest point above'}</p>
              </div>
            </div>

            <section className="card collection-points">
              <h3 className="card-title">Collection points on your route</h3>
              {assignedRoute && <p>{assignedRoute.routeName}</p>}
              {assignedRoute && liveRouteData?.bins?.some(bin => assignedRoute.binIds?.includes(bin.binId)) ? (
                <ul>{liveRouteData.bins.filter(bin => assignedRoute.binIds.includes(bin.binId)).map(bin => (
                  <li key={bin.binId}>
                    <div><strong>{bin.address?.street || bin.binId}</strong><small>{bin.wasteType} waste</small></div>
                    <span>{Number.isFinite(bin.fillLevel) ? bin.fillLevel + '% full' : 'Fill level unavailable'}</span>
                  </li>
                ))}</ul>
              ) : <p>Collection point details are currently unavailable.</p>}
              <button className="btn-link" onClick={() => navigate('/user/bins')}>Find a bin near me</button>
            </section>

          </section>

          <aside className="right-column">
            <div className="card">
              <h3 className="card-title">Recent Activity</h3>
              <div className="activity-list">
                {(!complaintsReady || activities.length === 0) && (
                  <div className="activity-item">
                    <div className="activity-dot activity-dot--info">.</div>
                    <div className="activity-content">
                      <h4>{complaintsReady ? 'No complaints yet' : 'Complaint history unavailable'}</h4>
                      <p>Your submitted complaint updates will appear here.</p>

                    </div>
                  </div>
                )}
                {complaintsReady && activities.map((item) => (
                  <div key={item.id} className="activity-item">
                    <div className={`activity-dot activity-dot--${item.status}`}>{item.status === 'success' ? 'V' : '.'}</div>
                    <div className="activity-content">
                      <h4>{item.title}</h4>
                      <p>{item.desc}</p>
                      <span className="activity-time">{item.time}</span>
                    </div>
                  </div>
                ))}
              </div>
              <button className="btn-link" onClick={() => handleNavigate('/user/complaints')}>
                View All Activity
              </button>
            </div>

            <CitizenContact />

            <button className="btn-save" onClick={handleLogout}>
              Logout
            </button>
          </aside>
        </div>

        {isEditModalOpen && <AccountProfile onClose={() => setIsEditModalOpen(false)} />}
      </div>
    </main>
  );
};

export default UserDashboard;
