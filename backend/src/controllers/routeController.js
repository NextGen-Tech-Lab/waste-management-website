import { compare } from '../services/comparison.js';
import { record, metrics, needsCheckpoint } from '../services/checkpoint.js';
import { scoring, recommend, recoverReports } from '../services/triage.js';
import Complaint from '../models/Complaint.js';
import { planDispatch } from '../services/dispatch.js';
import { CHENNAI_CENTER, CHENNAI_BIN_SEED, CHENNAI_VEHICLE_SEED, LIVE_ROUTE_BLUEPRINTS, drivingRoutes, geometryVersion, nowTimeLabel, pushActivity, isTruckOperational, createFleet, advance, checkpoint, projections } from '../services/fleet.js';
import Route from '../models/Route.js';
import Vehicle from '../models/Vehicle.js';
import Bin from '../models/Bin.js';
import { randomUUID as uuidv4 } from 'node:crypto';

let logisticsLiveState = null;

const initializeLogisticsLiveState = async () => {
  await seedChennaiDemoDataInternal();

  const totals = await Route.find({}).select('routeId wasteCollected').lean();
  const existingBins = await Bin.find({}).lean();
  return createFleet(existingBins, totals);
};

async function project(state, prior) {
  const [bins, trucks, routes] = projections(state, prior);
  const bulk = async (model, ops) => {
    if (!ops.length) return;
    record(ops, ops.length);
    await model.bulkWrite(ops);
  };
  // Absolute totals make replay after a failed write idempotent.
  await Promise.all([bulk(Bin, bins), bulk(Vehicle, trucks), bulk(Route, routes)]);
}

const conflict = message => Object.assign(new Error(message), { status: 409 });
async function refresh(base, edit, tick) {
  const fleet = Bin.db.collection('dispatch_fleets');
  const key = 'chennai-' + geometryVersion;
  if (!base.revision) await fleet.updateOne({ _id: key }, { $setOnInsert: { revision: 0 } }, { upsert: true });
  for (let attempt = 0; attempt < 4; attempt++) {
    const { revision, data } = await fleet.findOne({ _id: key });
    const now = Date.now();
    // Keep high-frequency telemetry in memory. Rebase on a competing durable change.
    const local = revision === base.revision && (tick || edit);
    const state = structuredClone(local || !data ? checkpoint(base) : data);
    state.routes = base.routes.map(route => ({ ...route, ...state.routes.find(r => r.routeId === route.routeId) }));
    if (!data || (!tick && !edit)) state.lastUpdatedAt = now;
    if (tick) advance(state, now);
    if (tick && attempt === 0) metrics.ticks++;
    const reports = await Complaint.find({
      status: { $in: ['accepted', 'pending'] }, category: { $in: ['overflowing_bin', 'missed_collection'] },
      createdAt: { $gte: new Date(now - 86400000) },
    }).select('userId binId location createdAt').lean();
    state.dispatch = planDispatch(state, reports, now);
    if (edit) {
      edit(state);
      state.dispatch = planDispatch(state, reports, now);
    }
    if (tick && !metrics.projectionPending && !needsCheckpoint(data, state, now) && now - lastViewer < 20000) {
      logisticsLiveState = state;
      return;
    }
    state.savedAt = now;
    state.revision = revision + 1;
    const result = await fleet.updateOne({ _id: key, revision }, {
      $set: { data: checkpoint(state) }, $inc: { revision: 1 },
    });
    if (!result.matchedCount) continue;
    record(checkpoint(state));
    metrics.lastSave = new Date();
    logisticsLiveState = state;
    // The fleet change has committed. Retry derived views on the next tick even
    // if one of the three collections is temporarily unavailable.
    try {
      await project(state, metrics.projectionPending || !base.revision ? null : data);
      metrics.projectionPending = false;
    } catch (error) {
      metrics.projectionPending = true;
      console.error('Fleet projection failed:', error.message);
    }
    return;
  }
  throw conflict('Fleet changed. Please try again.');
}

let pending = Promise.resolve();
function schedule(edit, tick = false) {
  const task = pending.then(() => refresh(logisticsLiveState, edit, tick));
  pending = task.catch(error => console.error('Dispatch update:', error.message));
  return task;
}

const getLiveSnapshot = (cachedVersion, admin = false) => {
  const state = logisticsLiveState;
  const bins = Object.values(state.binsByCode);
  const binsNeedPickup = state.dispatch.filter(row => row.priority || row.manual).length;
  const activeRoutesCount = state.routes.filter((route) => route.isEnabled !== false).length;
  const activeTrucksCount = state.trucks.filter((truck) => isTruckOperational(state, truck)).length;

  const routes = state.routes.map((route) => ({
    routeId: route.routeId,
    routeName: route.routeName,
    color: route.color,
    isClosed: route.isClosed,
    isEnabled: route.isEnabled !== false,
    labelPoint: {
      latitude: route.labelPoint[0],
      longitude: route.labelPoint[1],
    },
    path: cachedVersion === geometryVersion ? undefined : route.geoPath,
    binIds: route.binIds,
    stopDistances: route.stopDistances.slice(0, route.binIds.length),
    truckRegistration: route.truckRegistration,
  }));

  const trucks = state.trucks.map((truck) => {
    const capacity = truck.capacity || 1800;
    const currentLoad = truck.currentLoad || 0;
    const fillLevel = truck.currentFillLevel !== undefined ? truck.currentFillLevel : Math.round((currentLoad / capacity) * 100);
    return {
      vehicleId: truck.vehicleId,
      registrationNumber: truck.registrationNumber,
      driverName: truck.driverName,
      driverContact: truck.driverContact,
      capacity,
      currentLoad,
      currentFillLevel: fillLevel,
      fillLevel,
      totalCollections: truck.totalCollections || 0,
      routeId: truck.routeId,
      routeName: truck.routeName,
      status: isTruckOperational(state, truck) ? 'active' : 'paused',
      isEnabled: truck.isEnabled !== false,
      speedKmh: isTruckOperational(state, truck) ? Math.round(truck.speedKmh) : 0,
      progressKm: truck.progressKm,
      currentLocation: {
        latitude: truck.currentLocation[0],
        longitude: truck.currentLocation[1],
      },
    };
  });

  const assignments = new Map(state.dispatch.map(({ binId, vehicleId, status, eta, trend }) =>
    [binId, { vehicleId, status, eta, trend }]));
  const formattedBins = bins.map((bin) => ({
    binId: bin.binId,
    wasteType: bin.wasteType,
    address: {
      street: bin.area,
      city: 'Chennai',
      state: 'Tamil Nadu',
    },
    location: {
      latitude: bin.location[0],
      longitude: bin.location[1],
    },
    fillLevel: Math.floor(bin.dynamicFillLevel),
    dispatch: assignments.get(bin.binId),
    status: bin.status,
    lastCollectedAt: bin.lastCollectedAt,
  }));

  return {
    success: true,
    city: state.city,
    operations: admin ? {
      database: Bin.db.host?.endsWith('.mongodb.net') ? 'MongoDB Atlas' : 'MongoDB',
      host: process.env.RENDER === 'true' ? 'Render' : process.env.HOST_LABEL || 'Node.js',
      media: process.env.MEDIA_STORAGE === 'mongodb' ? 'GridFS' : process.env.LOCAL_EVIDENCE === '1' ? 'Local' : 'S3 + disk',
      comparisonAvailable: canCompare(), ...metrics, scoring, release: process.env.RELEASE_ID || process.env.RENDER_GIT_COMMIT?.slice(0, 8) || 'local-phase-4',
      demo: process.env.LOCAL_DEMO === '1', baseline: metrics.ticks * 14 } : undefined,
    dispatch: admin ? state.dispatch : undefined,
    geometryVersion,
    databaseConnected: Bin.db.readyState === 1,
    center: {
      latitude: state.center[0],
      longitude: state.center[1],
    },
    facility: state.facility,
    stats: {
      activeRoutes: activeRoutesCount,
      activeVehicles: activeTrucksCount,
      completedPickups: state.completedPickups,
      binsNeedPickup,
    },
    routes,
    trucks,
    bins: formattedBins,
    recentActivity: state.recentActivity,
    updatedAt: new Date(state.lastUpdatedAt),
  };
};

const seedChennaiDemoDataInternal = async () => {
  const binsByCode = {};

  for (const seedBin of CHENNAI_BIN_SEED) {
    const bin = await Bin.findOneAndUpdate(
      { binId: seedBin.binId },
      {
        $set: {
          binId: seedBin.binId,
          location: {
            type: 'Point',
            coordinates: [seedBin.longitude, seedBin.latitude],
          },
          address: {
            street: seedBin.area,
            city: 'Chennai',
            state: 'Tamil Nadu',
          },
          wasteType: seedBin.wasteType,
          capacity: 120,
        },
        $setOnInsert: {
          currentFillLevel: seedBin.fillLevel,
          status: seedBin.fillLevel >= 85 ? 'full' : 'active',
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    binsByCode[seedBin.binId] = bin;
  }

  const vehiclesByRegistration = {};

  for (const seedVehicle of CHENNAI_VEHICLE_SEED) {
    const vehicle = await Vehicle.findOneAndUpdate(
      { registrationNumber: seedVehicle.registrationNumber },
      {
        $set: {
          vehicleId: seedVehicle.vehicleId,
          registrationNumber: seedVehicle.registrationNumber,
          driverName: seedVehicle.driverName,
          driverContact: seedVehicle.driverContact,
          vehicleType: seedVehicle.vehicleType,
          capacity: seedVehicle.capacity,
        },
        $setOnInsert: {
          currentLocation: {
            type: 'Point',
            coordinates: [seedVehicle.longitude, seedVehicle.latitude],
          },
          status: seedVehicle.status,
          totalCollections: 0,
          currentLoad: 0,
          lastUpdated: new Date(),
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    vehiclesByRegistration[seedVehicle.registrationNumber] = vehicle;
  }

  for (const seedRoute of LIVE_ROUTE_BLUEPRINTS) {
    const vehicle = vehiclesByRegistration[seedRoute.truckRegistration];
    if (!vehicle) {
      continue;
    }

    const stops = seedRoute.binIds
      .map((binCode, index) => {
        const bin = binsByCode[binCode];
        if (!bin) {
          return null;
        }

        return {
          binId: bin._id,
          latitude: bin.location.coordinates[1],
          longitude: bin.location.coordinates[0],
          sequence: index + 1,
          status: 'pending',
        };
      })
      .filter(Boolean);

    const route = await Route.findOneAndUpdate(
      { routeId: seedRoute.routeId },
      {
        routeId: seedRoute.routeId,
        vehicleId: vehicle._id,
        routePath: drivingRoutes[seedRoute.routeId].points.map(([latitude, longitude], index) => ({
          latitude, longitude, sequence: index + 1,
        })),
        stops,
        startTime: new Date(),
        status: 'in_progress',
        notes: seedRoute.routeName,
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    await Vehicle.findByIdAndUpdate(vehicle._id, { currentRoute: route._id });
  }
};

export const createRoute = async (req, res) => {
  try {
    const { vehicleId, routePath, stops, startTime, notes } = req.body;

    if (!vehicleId || !routePath || !stops || !startTime) {
      return res.status(400).json({ message: 'Missing required fields' });
    }

    const route = new Route({
      routeId: uuidv4(),
      vehicleId,
      routePath,
      stops,
      startTime,
      notes,
      status: 'planned',
    });

    await route.save();

    // Update vehicle's current route
    await Vehicle.findByIdAndUpdate(vehicleId, { currentRoute: route._id });

    res.status(201).json({ message: 'Route created', route });
  } catch (error) {
    res.status(500).json({ message: 'Failed to create route', error: error.message });
  }
};

export const getRoutes = async (req, res) => {
  try {
    const { vehicleId, status } = req.query;
    let query = {};

    if (vehicleId) query.vehicleId = vehicleId;
    if (status) query.status = status;

    const routes = await Route.find(query)
      .populate('vehicleId', 'registrationNumber driverName')
      .sort({ startTime: -1 });

    res.status(200).json(routes);
  } catch (error) {
    res.status(500).json({ message: 'Failed to fetch routes', error: error.message });
  }
};

export const getRouteById = async (req, res) => {
  try {
    const route = await Route.findById(req.params.id)
      .populate('vehicleId')
      .populate('stops.binId');

    if (!route) {
      return res.status(404).json({ message: 'Route not found' });
    }

    res.status(200).json(route);
  } catch (error) {
    res.status(500).json({ message: 'Failed to fetch route', error: error.message });
  }
};

export const updateRouteStatus = async (req, res) => {
  try {
    const { status } = req.body;

    if (!status) {
      return res.status(400).json({ message: 'Status required' });
    }

    const updateData = { status, updatedAt: new Date() };

    if (status === 'completed') {
      updateData.endTime = new Date();
    }

    const route = await Route.findByIdAndUpdate(
      req.params.id,
      updateData,
      { new: true, runValidators: true }
    );

    if (!route) {
      return res.status(404).json({ message: 'Route not found' });
    }

    res.status(200).json({ message: 'Route updated', route });
  } catch (error) {
    res.status(500).json({ message: 'Failed to update route', error: error.message });
  }
};

export const updateRouteStop = async (req, res) => {
  try {
    const { stopIndex, arrivedAt, departedAt, wasteCollected, status } = req.body;

    if (stopIndex === undefined) {
      return res.status(400).json({ message: 'Stop index required' });
    }

    const route = await Route.findById(req.params.id);

    if (!route) {
      return res.status(404).json({ message: 'Route not found' });
    }

    if (stopIndex >= route.stops.length) {
      return res.status(400).json({ message: 'Invalid stop index' });
    }

    if (arrivedAt) route.stops[stopIndex].arrivedAt = arrivedAt;
    if (departedAt) route.stops[stopIndex].departedAt = departedAt;
    if (wasteCollected) route.stops[stopIndex].wasteCollected = wasteCollected;
    if (status) route.stops[stopIndex].status = status;

    await route.save();

    res.status(200).json({ message: 'Stop updated', route });
  } catch (error) {
    res.status(500).json({ message: 'Failed to update stop', error: error.message });
  }
};

export const getRouteAnalytics = async (req, res) => {
  try {
    const totalRoutes = await Route.countDocuments();
    const completedRoutes = await Route.countDocuments({ status: 'completed' });
    const avgDistance = await Route.aggregate([
      { $group: { _id: null, avgDist: { $avg: '$distance' } } },
    ]);
    const avgWasteCollected = await Route.aggregate([
      { $group: { _id: null, avgWaste: { $avg: '$wasteCollected' } } },
    ]);

    res.status(200).json({
      totalRoutes,
      completedRoutes,
      activeRoutes: totalRoutes - completedRoutes,
      avgDistance: avgDistance[0]?.avgDist || 0,
      avgWasteCollected: avgWasteCollected[0]?.avgWaste || 0,
      completionRate: totalRoutes > 0 ? ((completedRoutes / totalRoutes) * 100).toFixed(2) + '%' : '0%',
    });
  } catch (error) {
    res.status(500).json({ message: 'Failed to fetch analytics', error: error.message });
  }
};

/**
 * Seed demo logistics data for Chennai city.
 * Route: POST /api/routes/seed-demo/chennai
 */
export const seedChennaiDemoData = async (req, res) => {
  try {
    await seedChennaiDemoDataInternal();

    res.status(200).json({
      success: true,
      message: 'Chennai demo logistics data seeded successfully',
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Failed to seed Chennai demo data',
      error: error.message,
    });
  }
};

/**
 * Get logistics map payload (bins + vehicles + route paths)
 * Route: GET /api/routes/logistics-map?city=chennai
 */
export const getLogisticsMapData = async (req, res) => {
  try {
    const city = String(req.query.city || 'chennai').toLowerCase();

    if (city !== 'chennai') {
      return res.status(400).json({
        success: false,
        message: 'Only chennai demo map is currently supported',
      });
    }

    let bins = await Bin.find({ status: { $in: ['active', 'full'] } }).sort({ updatedAt: -1 }).limit(250);
    let vehicles = await Vehicle.find({ status: { $in: ['active', 'on_break'] } })
      .populate('currentRoute')
      .sort({ updatedAt: -1 })
      .limit(100);

    if (bins.length === 0 || vehicles.length === 0) {
      await seedChennaiDemoDataInternal();
      bins = await Bin.find({ status: { $in: ['active', 'full'] } }).sort({ updatedAt: -1 }).limit(250);
      vehicles = await Vehicle.find({ status: { $in: ['active', 'on_break'] } })
        .populate('currentRoute')
        .sort({ updatedAt: -1 })
        .limit(100);
    }

    res.status(200).json({
      success: true,
      city: 'Chennai',
      center: CHENNAI_CENTER,
      bins,
      vehicles,
      updatedAt: new Date(),
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Failed to fetch logistics map data',
      error: error.message,
    });
  }
};

let simulationInterval = null;

// Public aggregate only. Never expose driver or complaint details here.
export async function getCollectionImpact(req, res) {
  try {
    const routes = await Route.find({ routeId: { $in: LIVE_ROUTE_BLUEPRINTS.map(route => route.routeId) } })
      .select('routeId wasteCollected stops.binId').lean();
    const bins = await Bin.find({ _id: { $in: routes.flatMap(route => route.stops.map(stop => stop.binId)) } })
      .select('lastCollectedAt').lean();
    res.json({
      routes: routes.map(route => ({
        name: LIVE_ROUTE_BLUEPRINTS.find(item => item.routeId === route.routeId).routeName,
        litres: route.wasteCollected ?? 0,
      })),
      points: bins.length,
      serviced: bins.filter(bin => bin.lastCollectedAt).length,
      updatedAt: new Date(),
    });
  } catch {
    res.status(503).json({ message: 'Collection records unavailable.' });
  }
}

let startingSimulation;
let lastViewer = 0;
const ensureSimulationRunning = async () => {
  lastViewer = Date.now();
  if (!logisticsLiveState || !simulationInterval) {
    startingSimulation ??= (logisticsLiveState
      ? refresh(logisticsLiveState)
      : initializeLogisticsLiveState().then(base => refresh(base))
    ).finally(() => { startingSimulation = null; });
    await startingSimulation;
  }
  if (!simulationInterval) {
    let ticking = false;
    simulationInterval = setInterval(async () => {
      if (ticking) return;
      ticking = true;
      try {
        await schedule(null, true);
        if (Date.now() - lastViewer >= 20000 && !metrics.projectionPending) {
          clearInterval(simulationInterval);
          simulationInterval = null;
          metrics.idleStops++;
        }
      }
      catch { /* Last committed snapshot remains available. */ }
      finally { ticking = false; }
    }, 2500);
  }
};

// Seed once and recover outstanding work, but do not advance the fleet without viewers.
export async function initializeOnWake() {
  startingSimulation = initializeLogisticsLiveState().then(base => refresh(base));
  try { await startingSimulation; recoverReports(); }
  catch (error) { console.error('Initial checkpoint:', error.message); throw error; }
  finally { startingSimulation = null; }
}

export async function testScorer(req, res) {
  if (process.env.LOCAL_DEMO !== '1' || typeof req.body?.simulate !== 'boolean') return res.sendStatus(404);
  scoring.simulate = req.body.simulate;
  const result = await recommend({ complaintId: uuidv4(), category: 'overflowing_bin', severity: 'high',
    subject: 'Overflowing bin', description: '' });
  await recoverReports();
  res.json(result);
}

/**
 * Backend-driven live logistics snapshot.
 * Route: GET /api/routes/logistics-live?city=chennai
 */
export const getLogisticsLiveData = async (req, res) => {
  try {
    const city = String(req.query.city || 'chennai').toLowerCase();
    if (city !== 'chennai') {
      return res.status(400).json({
        success: false,
        message: 'Only chennai live map is currently supported',
      });
    }

    await ensureSimulationRunning();
    if (req.user.role === 'admin' && Date.now() - (scoring.checkedAt || 0) > 10000) {
      const [pendingReports, pendingPhotos] = await Promise.all([
        Complaint.countDocuments({ 'triage.state': 'pending' }),
        Complaint.countDocuments({ evidencePending: true }),
      ]);
      Object.assign(scoring, { pendingReports, pendingPhotos, checkedAt: Date.now() });
      if (pendingReports) recoverReports();
    }

    if (Date.now() - logisticsLiveState.lastUpdatedAt > 15000) return res.status(503).json({ message: 'Telemetry is stale' });
    return res.status(200).json(getLiveSnapshot(req.query.geometryVersion, req.user.role === 'admin'));
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: 'Failed to fetch live logistics data',
      error: error.message,
    });
  }
};

/**
 * Toggle route/truck operation in live logistics simulation.
 * Route: PUT /api/routes/logistics-live/toggle
 */
async function changeDispatch(res, edit) {
  try {
    await ensureSimulationRunning();
    await schedule(edit);
    res.json(getLiveSnapshot(undefined, true));
  } catch (error) {
    res.status(error.status || 503).json({ message: error.status ? error.message : 'Dispatch unavailable' });
  }
}

export function updateLogisticsLiveToggle(req, res) {
  const { type, id, enabled } = req.body || {};
  if (!['route', 'truck'].includes(type) || !id || typeof enabled !== 'boolean' ||
      String(req.query.city || 'chennai').toLowerCase() !== 'chennai') {
    return res.status(400).json({ message: 'Invalid logistics toggle' });
  }
  return changeDispatch(res, state => {
    const item = type === 'route' ? state.routes.find(r => r.routeId === id) : state.trucks.find(t => t.vehicleId === id);
    if (!item) throw Object.assign(new Error('Unknown route or vehicle'), { status: 404 });
    item.isEnabled = enabled;
    pushActivity(state, { id: id + Date.now(), time: nowTimeLabel(), tone: enabled ? 'success' : 'danger',
      title: (item.registrationNumber || item.routeName) + (enabled ? ' resumed' : ' paused'),
      detail: 'Pickup assignments recalculated' });
  });
}

export function overrideDispatch(req, res) {
  const { binId, vehicleId, reason, version } = req.body || {};
  if (typeof reason !== 'string' || !reason.trim() || reason.length > 200 ||
      !Number.isInteger(version) || typeof binId !== 'string' || typeof vehicleId !== 'string') {
    return res.status(400).json({ message: 'Select a truck and give a reason (up to 200 characters).' });
  }
  return changeDispatch(res, state => {
    const job = state.dispatch.find(j => j.binId === binId);
    if (!job?.priority || job.version !== version) throw conflict('Assignment changed. Refresh and retry.');
    const bin = state.binsByCode[binId];
    if (vehicleId) {
      const candidate = job.candidates.find(c => c.vehicleId === vehicleId);
      if (!candidate || (candidate.excluded && !candidate.reassignable)) throw conflict('This truck is unavailable.');
      bin.override = { vehicleId };
    } else delete bin.override;
    bin.version = version + 1;
    state.audit = [...(state.audit || []).slice(-99), { binId, vehicleId, version, reason: reason.trim(),
      at: new Date(), userId: req.user.userId }];
    pushActivity(state, { id: binId + Date.now(), time: nowTimeLabel(), tone: 'info',
      title: 'Dispatch updated at ' + bin.area, detail: vehicleId || 'Automatic selection restored' });
  });
}

function canCompare() {
  return process.env.LOCAL_DEMO === '1' && ['127.0.0.1', 'localhost', '::1'].includes(Bin.db.host);
}

let comparing = false;
export async function compareFleet(req, res) {
  if (!canCompare()) return res.sendStatus(404);
  const scenario = req.body?.scenario;
  if (!['normal', 'recovery'].includes(scenario)) {
    return res.status(400).json({ message: 'Choose normal or recovery.' });
  }
  if (comparing) return res.status(409).json({ message: 'A comparison is running. Try again shortly.' });
  comparing = true;
  try {
    const db = Bin.db.getClient().db('ecomanage_replay');
    res.json(await compare(db, scenario));
  } catch (error) {
    console.error('Local fleet comparison:', error.message);
    res.status(503).json({ message: 'Could not complete the local database comparison.' });
  } finally { comparing = false; }
}
