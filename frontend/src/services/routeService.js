import apiClient from './apiClient.js';

// Poll at the simulation cadence only while a map is visible.
export function watchFleet(refresh) {
  let timer, stopped = false, running = false;
  async function run() {
    clearTimeout(timer);
    if (stopped || document.hidden || running) return;
    running = true;
    try { await refresh(); }
    finally {
      running = false;
      if (!stopped && !document.hidden) timer = setTimeout(run, navigator.onLine ? 3000 : 15000);
    }
  }
  document.addEventListener('visibilitychange', run);
  window.addEventListener('online', run);
  run();
  return () => {
    stopped = true;
    clearTimeout(timer);
    document.removeEventListener('visibilitychange', run);
    window.removeEventListener('online', run);
  };
}

const geometryCache = new Map();

export const routeService = {
  compare: async scenario => (await apiClient.post('/routes/comparison', { scenario }, { timeout: 90000 })).data,
  dispatch: async body => (await apiClient.put('/routes/logistics-live/dispatch', body)).data,
  createRoute: async (routeData) => {
    const response = await apiClient.post('/routes', routeData);
    return response.data;
  },

  getRoutes: async (filters = {}) => {
    const params = new URLSearchParams(filters).toString();
    const response = await apiClient.get(`/routes?${params}`);
    return response.data;
  },

  getRouteById: async (id) => {
    const response = await apiClient.get(`/routes/${id}`);
    return response.data;
  },

  updateRouteStatus: async (id, status) => {
    const response = await apiClient.put(`/routes/${id}/status`, { status });
    return response.data;
  },

  updateRouteStop: async (id, stopData) => {
    const response = await apiClient.put(`/routes/${id}/stop`, stopData);
    return response.data;
  },

  getRouteAnalytics: async () => {
    const response = await apiClient.get('/routes/analytics');
    return response.data;
  },

  getLogisticsMapData: async (city = 'chennai') => {
    const response = await apiClient.get(`/routes/logistics-map?city=${city}`);
    return response.data;
  },

  getLogisticsLiveData: async (city = 'chennai') => {
    const cached = geometryCache.get(city);
    const { data } = await apiClient.get('/routes/logistics-live', {
      timeout: 10000,
      params: { city, geometryVersion: cached?.version },
    });
    if (cached && data.geometryVersion === cached.version) {
      for (const route of data.routes) route.path = cached.paths.get(route.routeId);
    } else {
      geometryCache.set(city, {
        version: data.geometryVersion,
        paths: new Map(data.routes.map(route => [route.routeId, route.path])),
      });
    }
    return data;
  },

  updateLogisticsLiveToggle: async (type, id, enabled, city = 'chennai') => {
    const response = await apiClient.put(`/routes/logistics-live/toggle?city=${city}`, {
      type,
      id,
      enabled,
    });
    return response.data;
  },

  seedChennaiDemoData: async () => {
    const response = await apiClient.post('/routes/seed-demo/chennai');
    return response.data;
  },
};

export default routeService;
