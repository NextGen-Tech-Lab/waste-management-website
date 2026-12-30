import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { completePickup } from './dispatch.js';

const CHENNAI_CENTER = {
  latitude: 13.0827,
  longitude: 80.2707,
};

const CHENNAI_BIN_SEED = [
  { binId: 'CHN-BIN-001', latitude: 13.0863, longitude: 80.2701, wasteType: 'mixed', fillLevel: 78, area: 'Parrys Corner' },
  { binId: 'CHN-BIN-002', latitude: 13.0584, longitude: 80.2755, wasteType: 'organic', fillLevel: 61, area: 'Mylapore Tank' },
  { binId: 'CHN-BIN-003', latitude: 13.0487, longitude: 80.2425, wasteType: 'recyclable', fillLevel: 49, area: 'T Nagar Bus Stand' },
  { binId: 'CHN-BIN-004', latitude: 13.0672, longitude: 80.2378, wasteType: 'plastic', fillLevel: 82, area: 'Nungambakkam High Road' },
  { binId: 'CHN-BIN-005', latitude: 13.0849, longitude: 80.2896, wasteType: 'mixed', fillLevel: 35, area: 'Washermanpet Market' },
  { binId: 'CHN-BIN-006', latitude: 13.0358, longitude: 80.2529, wasteType: 'organic', fillLevel: 57, area: 'Saidapet Court' },
  { binId: 'CHN-BIN-007', latitude: 13.0991, longitude: 80.2192, wasteType: 'hazardous', fillLevel: 73, area: 'Anna Nagar West' },
  { binId: 'CHN-BIN-008', latitude: 13.1102, longitude: 80.2865, wasteType: 'recyclable', fillLevel: 44, area: 'Tondiarpet Depot' },
  { binId: 'CHN-BIN-009', latitude: 13.0176, longitude: 80.2249, wasteType: 'plastic', fillLevel: 69, area: 'Guindy Junction' },
  { binId: 'CHN-BIN-010', latitude: 13.1241, longitude: 80.2051, wasteType: 'mixed', fillLevel: 53, area: 'Mogappair East' },
];

const CHENNAI_VEHICLE_SEED = [
  {
    vehicleId: 'CHN-VEH-001',
    registrationNumber: 'TN-01-EM-1101',
    driverName: 'Arun Kumar',
    driverContact: '+919840001101',
    vehicleType: 'compactor',
    capacity: 1800,
    latitude: 13.0843,
    longitude: 80.2632,
    status: 'active',
  },
  {
    vehicleId: 'CHN-VEH-002',
    registrationNumber: 'TN-01-EM-1102',
    driverName: 'Senthil Raj',
    driverContact: '+919840001102',
    vehicleType: 'tipper',
    capacity: 2200,
    latitude: 13.0543,
    longitude: 80.2504,
    status: 'active',
  },
  {
    vehicleId: 'CHN-VEH-003',
    registrationNumber: 'TN-01-EM-1103',
    driverName: 'Madhan G',
    driverContact: '+919840001103',
    vehicleType: 'open_bed',
    capacity: 1500,
    latitude: 13.1004,
    longitude: 80.2256,
    status: 'active',
  },
  {
    vehicleId: 'CHN-VEH-004',
    registrationNumber: 'TN-01-EM-1104',
    driverName: 'Lakshmi Devi',
    driverContact: '+919840001104',
    vehicleType: 'compactor',
    capacity: 1900,
    latitude: 13.0242,
    longitude: 80.2364,
    status: 'on_break',
  },
];

const CHENNAI_FACILITY = {
  id: 'CHN-FAC-001',
  name: 'Chennai Transfer & Recovery Facility',
  latitude: 13.0678,
  longitude: 80.2372,
};

const LIVE_ROUTE_BLUEPRINTS = [
  {
    routeId: 'CHN-ROUTE-001',
    routeName: 'North Harbor Loop',
    color: '#ff6b00',
    truckRegistration: 'TN-01-EM-1101',
    binIds: ['CHN-BIN-001', 'CHN-BIN-005', 'CHN-BIN-008'],
    approach: [[13.0794, 80.2518]],
  },
  {
    routeId: 'CHN-ROUTE-002',
    routeName: 'Central Grid Loop',
    color: '#0066ff',
    truckRegistration: 'TN-01-EM-1102',
    binIds: ['CHN-BIN-003', 'CHN-BIN-004', 'CHN-BIN-007'],
    approach: [[13.0601, 80.2412]],
  },
  {
    routeId: 'CHN-ROUTE-003',
    routeName: 'West Ring Loop',
    color: '#00a43b',
    truckRegistration: 'TN-01-EM-1103',
    binIds: ['CHN-BIN-010', 'CHN-BIN-007', 'CHN-BIN-009'],
    approach: [[13.0856, 80.2294]],
  },
  {
    routeId: 'CHN-ROUTE-004',
    routeName: 'South Marina Loop',
    color: '#9c27b0',
    truckRegistration: 'TN-01-EM-1104',
    binIds: ['CHN-BIN-002', 'CHN-BIN-006', 'CHN-BIN-009'],
    approach: [[13.0493, 80.2452]],
  },
];

const roadFile = readFileSync(new URL('../data/chennaiDrivingRoutes.json', import.meta.url));
const drivingRoutes = JSON.parse(roadFile).routes;
const geometryVersion = createHash('sha256').update(roadFile).digest('hex').slice(0, 16);


const getDistanceKm = (lat1, lon1, lat2, lon2) => {
  const toRad = (value) => (value * Math.PI) / 180;
  const earthRadiusKm = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return earthRadiusKm * c;
};

const buildPathSegments = (path) => {
  const segments = [];
  let totalDistanceKm = 0;

  for (let index = 0; index < path.length - 1; index += 1) {
    const start = path[index];
    const end = path[index + 1];
    const distanceKm = getDistanceKm(start[0], start[1], end[0], end[1]);
    totalDistanceKm += distanceKm;
    segments.push({ start, end, distanceKm, cumulativeEndKm: totalDistanceKm });
  }

  return { segments, totalDistanceKm };
};

const interpolatePosition = (route, progressKm) => {
  if (!route?.segments?.length || route.totalDistanceKm <= 0) {
    return route?.path?.[0] || [CHENNAI_FACILITY.latitude, CHENNAI_FACILITY.longitude];
  }

  let normalized = progressKm % route.totalDistanceKm;
  if (normalized < 0) normalized += route.totalDistanceKm;

  for (const segment of route.segments) {
    const segmentStartCumulative = segment.cumulativeEndKm - segment.distanceKm;
    if (normalized <= segment.cumulativeEndKm) {
      const localDistance = normalized - segmentStartCumulative;
      const fraction = segment.distanceKm === 0 ? 0 : localDistance / segment.distanceKm;
      const lat = segment.start[0] + (segment.end[0] - segment.start[0]) * fraction;
      const lng = segment.start[1] + (segment.end[1] - segment.start[1]) * fraction;
      return [lat, lng];
    }
  }

  return route.path[0];
};

const nowTimeLabel = (at = Date.now()) =>
  new Date(at).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });

const pushActivity = (state, entry) => {
  state.recentActivity = [entry, ...state.recentActivity].slice(0, 8);
};

const isTruckOperational = (state, truck) => {
  const route = state.routes.find((item) => item.routeId === truck.routeId);
  if (!route) {
    return false;
  }

  return route.isEnabled !== false && truck.isEnabled !== false;
};

function createFleet(existingBins, totals, now = Date.now()) {
  const dbBinsMap = existingBins.reduce((acc, b) => {
    acc[b.binId] = b;
    return acc;
  }, {});

  const binsByCode = CHENNAI_BIN_SEED.reduce((acc, seedBin) => {
    const dbBin = dbBinsMap[seedBin.binId];
    const initialFill = dbBin?.currentFillLevel !== undefined ? dbBin.currentFillLevel : seedBin.fillLevel;
    acc[seedBin.binId] = {
      dbId: String(dbBin._id), capacity: dbBin.capacity, readings: [],
      binId: seedBin.binId,
      wasteType: dbBin?.wasteType || seedBin.wasteType,
      area: seedBin.area,
      location: [seedBin.latitude, seedBin.longitude],
      dynamicFillLevel: initialFill,
      lastCollectedAt: dbBin?.lastCollectedAt || null,
      status: initialFill >= 85 ? 'full' : 'active',
    };
    return acc;
  }, {});

  const vehiclesByReg = CHENNAI_VEHICLE_SEED.reduce((acc, vehicle) => {
    acc[vehicle.registrationNumber] = vehicle;
    return acc;
  }, {});

  const routes = LIVE_ROUTE_BLUEPRINTS.map((blueprint) => {
    const { points, stopIndices } = drivingRoutes[blueprint.routeId];
    if (stopIndices.length !== blueprint.binIds.length + 1 || blueprint.binIds.some((code, i) => {
      const point = points[stopIndices[i]];
      return !point || getDistanceKm(...binsByCode[code].location, point[0], point[1]) > 0.08;
    })) throw Error('Invalid road stops for ' + blueprint.routeId);
    const path = points.map(([latitude, longitude]) => [latitude, longitude]);
    const { segments, totalDistanceKm } = buildPathSegments(path);
    return {
      wasteCollected: totals.find(r => r.routeId === blueprint.routeId)?.wasteCollected ?? 0,
      routeId: blueprint.routeId,
      routeName: blueprint.routeName,
      color: blueprint.color,
      path,
      geoPath: path.map(([latitude, longitude], i) => ({
        latitude, longitude, distanceKm: i ? segments[i - 1].cumulativeEndKm : 0,
      })),
      stopDistances: stopIndices.map(i => segments[i - 1].cumulativeEndKm),
      points,
      segments,
      totalDistanceKm,
      binIds: blueprint.binIds,
      isClosed: true,
      isEnabled: true,
      labelPoint: path[Math.floor(path.length / 2)],
      truckRegistration: blueprint.truckRegistration,
    };
  });

  const trucks = routes.map((route, index) => {
    const seededVehicle = vehiclesByReg[route.truckRegistration] || CHENNAI_VEHICLE_SEED[index];
    const firstSegmentDistance = route.stopDistances[0];
    const progressKm = Math.max(0, firstSegmentDistance - 0.05 - index * 0.01);
    const position = interpolatePosition(route, progressKm);
    const capacity = seededVehicle.capacity || 1800;
    return {
      vehicleId: seededVehicle.vehicleId,
      registrationNumber: seededVehicle.registrationNumber,
      driverName: seededVehicle.driverName,
      driverContact: seededVehicle.driverContact,
      capacity,
      currentLoad: 0,
      currentFillLevel: 0,
      totalCollections: 0,
      routeId: route.routeId,
      routeName: route.routeName,
      speedKmh: 18,
      status: 'active',
      isEnabled: true,
      progressKm,
      currentLocation: position,
    };
  });

  return {
    city: 'Chennai',
    center: [CHENNAI_CENTER.latitude, CHENNAI_CENTER.longitude],
    facility: CHENNAI_FACILITY,
    binsByCode,
    routes,
    trucks,
    dispatch: [], completedPickups: 0,
    recentActivity: [
      {
        id: `activity-${now}-1`,
        time: nowTimeLabel(now),
        title: 'Live logistics stream connected',
        detail: 'All four route telemetry channels are reporting from Chennai.',
        note: 'Backend-driven updates enabled',
        tone: 'success',
      },
    ],
    lastUpdatedAt: now,
  };
};

function advance(state, now) {
  const seconds = Math.min(5, (now - state.lastUpdatedAt) / 1000);
  if (seconds < 1) return;
  state.lastUpdatedAt = now;
  for (const [i, bin] of Object.values(state.binsByCode).entries()) {
    // Accelerated demo, varying demand per neighbourhood. Forecasts only see readings.
    const rate = 0.7 + (i * 7 % 9) * 0.23;
    bin.dynamicFillLevel = Math.min(100, bin.dynamicFillLevel + seconds * rate / 60);
    bin.status = bin.dynamicFillLevel >= 85 ? 'full' : 'active';
    bin.readings = [...bin.readings.slice(-23), { at: now, fill: bin.dynamicFillLevel }];
  }

  for (const truck of state.trucks) {
    if (!isTruckOperational(state, truck)) continue;
    const route = state.routes.find(r => r.routeId === truck.routeId);
    const start = truck.progressKm;
    const segment = route.segments.findIndex(s => s.cumulativeEndKm > start);
    const change = route.points[segment + 1][2] - truck.speedKmh;
    truck.speedKmh += Math.sign(change) * Math.min(Math.abs(change), 3 * seconds);
    const end = start + truck.speedKmh * seconds / 3600;
    truck.progressKm = end % route.totalDistanceKm;
    truck.currentLocation = interpolatePosition(route, truck.progressKm);
    for (const [index, stop] of route.stopDistances.entries()) {
      const target = stop < start ? stop + route.totalDistanceKm : stop;
      if (target > end) continue;
      const bin = state.binsByCode[route.binIds[index]];
      if (!bin) {
        truck.currentLoad = truck.currentFillLevel = 0;
        continue;
      }
      const job = state.dispatch.find(row => row.binId === bin.binId);
      if (job?.vehicleId !== truck.vehicleId) continue;
      const litres = completePickup(bin, truck, job.version, now);
      if (!litres) continue;
      state.completedPickups++;
      route.wasteCollected += litres;
      state.pickups = [...(state.pickups || []).slice(-99), {
        id: bin.binId + '-' + job.version, at: new Date(now), litres,
        vehicleId: truck.vehicleId, routeId: route.routeId, binId: bin.binId, reason: job.reason,
      }];
      pushActivity(state, {
        id: bin.binId + '-' + job.version, time: nowTimeLabel(now), tone: 'success',
        title: truck.registrationNumber + ' collected ' + litres + ' L at ' + bin.area,
        detail: job.reason + ' · ' + truck.currentLoad + ' / ' + truck.capacity + ' L on board',
      });
    }
  }
}

// One atomic checkpoint for the four interdependent routes. A stale writer must
// replan against the winning revision before it can change any owner or total.
function checkpoint(state) {
  const { routes, dispatch, ...data } = state;
  return { ...data, routes: routes.map(({ routeId, isEnabled, wasteCollected }) =>
    ({ routeId, isEnabled, wasteCollected })),
    dispatch: dispatch.map(({ binId, version, vehicleId, reason }) => ({ binId, version, vehicleId, reason })) };
}

function projections(state, prior) {
  const bins = Object.values(state.binsByCode).filter(bin => {
    const old = prior?.binsByCode[bin.binId];
    return !old || old.dynamicFillLevel !== bin.dynamicFillLevel || old.status !== bin.status;
  });
  const trucks = state.trucks.filter((t,i) => {
    const old = prior?.trucks[i];
    return !old || old.progressKm !== t.progressKm || old.currentLoad !== t.currentLoad ||
      isTruckOperational(state, t) !== isTruckOperational(prior, old);
  });
  const routes = state.routes.filter((r,i) => !prior || prior.routes[i].isEnabled !== r.isEnabled ||
    prior.routes[i].wasteCollected !== r.wasteCollected);
  return [
    bins.map(bin => ({ updateOne: {
      filter: { binId: bin.binId }, update: { $set: { currentFillLevel: bin.dynamicFillLevel,
        lastCollectedAt: bin.lastCollectedAt, status: bin.status } },
    } })),
    trucks.map(t => ({ updateOne: {
      filter: { vehicleId: t.vehicleId }, update: { $set: {
        'currentLocation.coordinates': [...t.currentLocation].reverse(), currentLoad: t.currentLoad,
        currentFillLevel: t.currentFillLevel, totalCollections: t.totalCollections,
        status: isTruckOperational(state, t) ? 'active' : 'on_break', lastUpdated: new Date(state.lastUpdatedAt),
      } },
    } })),
    routes.map(r => ({ updateOne: {
      filter: { routeId: r.routeId }, update: { $set: {
        wasteCollected: r.wasteCollected, status: r.isEnabled ? 'in_progress' : 'planned',
      } },
    } })),
  ];
}

export { CHENNAI_CENTER, CHENNAI_BIN_SEED, CHENNAI_VEHICLE_SEED, LIVE_ROUTE_BLUEPRINTS, drivingRoutes, geometryVersion, nowTimeLabel, pushActivity, isTruckOperational, createFleet, advance, checkpoint, projections };
