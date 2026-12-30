import { useEffect, useRef, useState } from 'react';
import {
  Box,
  Container,
  Grid,
  Card,
  CardContent,
  Typography,
  TextField,
  Button,
  CircularProgress,
  Chip,
  Alert,
  FormControl,
  InputLabel,
  Select,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Checkbox, FormControlLabel,
} from '@mui/material';
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import binService from '../services/binService.js';

import pinUrl from 'leaflet/dist/images/marker-icon.png';
import pinRetinaUrl from 'leaflet/dist/images/marker-icon-2x.png';
import pinShadowUrl from 'leaflet/dist/images/marker-shadow.png';

const binIcon = L.icon({ iconUrl: pinUrl, iconRetinaUrl: pinRetinaUrl, shadowUrl: pinShadowUrl,
  iconSize: [25, 41], iconAnchor: [12, 41], popupAnchor: [1, -34] });
const originIcon = L.divIcon({ className: '', html: '<span style="display:block;width:16px;height:16px;border:3px solid white;border-radius:50%;background:#186639;box-shadow:0 0 0 2px #186639"></span>', iconSize: [16,16], iconAnchor: [8,8] });
const defaults = { location: 'Chennai', nearestCount: 5, wasteType: '', availableOnly: false };
const chennai = { latitude: 13.0827, longitude: 80.2707 };

function FitBounds({ points }) {
  const map = useMap();
  useEffect(() => {
    const fit = () => map.fitBounds(points, { padding: [28, 28], maxZoom: 16 });
    fit();
    const observer = new ResizeObserver(() => { map.invalidateSize(); fit(); });
    observer.observe(map.getContainer());
    return () => observer.disconnect();
  }, [points, map]);
  return null;
}

async function resolvePoint(query, bins, signal) {
  const pair = query.match(/^([-+]?\d+(?:\.\d+)?)\s*,\s*([-+]?\d+(?:\.\d+)?)$/);
  if (pair) {
    const latitude = Number(pair[1]), longitude = Number(pair[2]);
    if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) throw new Error('Enter a latitude between −90 and 90 and a longitude between −180 and 180.');
    return { latitude, longitude };
  }
  const normalize = value => value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const name = normalize(query);
  if (name === 'chennai') return chennai;
  const matches = bins.filter(bin => {
    const street = normalize(bin.address?.street || '');
    return street && (street === name || normalize(street + ' ' + bin.address?.city) === name ||
      (name.length >= 3 && (' ' + street + ' ').includes(' ' + name + ' ')));
  });
  if (matches.length === 1) {
    const [longitude, latitude] = matches[0].location.coordinates;
    return { latitude, longitude, displayName: matches[0].address.street };
  }
  const params = new URLSearchParams({ format: 'jsonv2', limit: '1', q: query });
  const response = await fetch('https://nominatim.openstreetmap.org/search?' + params, { signal });
  if (!response.ok) throw new Error('Place lookup is unavailable. Try a bin area or enter coordinates.');
  const [place] = await response.json();
  if (!place) throw new Error('Place not found. Try a more specific address or enter coordinates.');
  return { latitude: Number(place.lat), longitude: Number(place.lon), displayName: place.display_name };
}

// Haversine formula to calculate distance between two coordinates in km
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

const BinsNearMe = () => {
  const [bins, setBins] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [resolvedLocation, setResolvedLocation] = useState(null);
  const [filters, setFilters] = useState(defaults);
  const [selectedBinPath, setSelectedBinPath] = useState(null);
  const [routeGeometry, setRouteGeometry] = useState(null);
  const [routingLoading, setRoutingLoading] = useState(false);
  const [routingError, setRoutingError] = useState('');
  const searchRequest = useRef(null);
  const routeRequest = useRef(null);

  async function search(criteria, detect = false) {
    searchRequest.current?.abort();
    const request = new AbortController();
    searchRequest.current = request;
    setLoading(true);
    setError('');
    setResolvedLocation(null);
    setBins([]);
    try {
      const query = criteria.location.trim();
      const count = Number(criteria.nearestCount);
      if (!detect && !query) throw new Error('Enter an address, area or coordinates.');
      if (!Number.isSafeInteger(count) || count < 1) throw new Error('Enter a positive whole number of bins.');
      let point;
      if (detect) {
        if (!navigator.geolocation) throw new Error('Location is unavailable. Enter an area or coordinates.');
        const position = await new Promise((resolve, reject) => navigator.geolocation.getCurrentPosition(resolve,
          () => reject(new Error('Could not access your location. Allow location access or enter an area manually.')),
          { timeout: 10000, maximumAge: 60000 }));
        point = { latitude: position.coords.latitude, longitude: position.coords.longitude };
        if (request.signal.aborted) return;
        setFilters(prev => ({ ...prev, location: point.latitude + ', ' + point.longitude }));
      }
      const all = await binService.getAllBins();
      if (request.signal.aborted) return;
      const mapped = all.filter(bin => bin.location?.coordinates?.length === 2 && bin.location.coordinates.every(Number.isFinite));
      point ??= await resolvePoint(query, mapped, AbortSignal.any([request.signal, AbortSignal.timeout(10000)]));
      if (request.signal.aborted) return;
      const results = mapped.filter(bin => (!criteria.wasteType || bin.wasteType === criteria.wasteType) &&
        (!criteria.availableOnly || (bin.status === 'active' && bin.currentFillLevel < 100)))
        .map(bin => ({ ...bin, distance: getDistanceKm(point.latitude, point.longitude, bin.location.coordinates[1], bin.location.coordinates[0]) }))
        .sort((left, right) => left.distance - right.distance);
      setResolvedLocation(point);
      setBins(results.slice(0, count));
    } catch (err) {
      if (!request.signal.aborted) setError(err.response?.data?.message || (err instanceof TypeError || err.name === 'TimeoutError' ? 'Search service unavailable. Try a listed area or coordinates, then search again.' : err.message));
    } finally {
      if (!request.signal.aborted) setLoading(false);
    }
  }

  useEffect(() => {
    search(defaults);
    return () => { searchRequest.current?.abort(); routeRequest.current?.abort(); };
  }, []);

  function handleFilterChange(event) {
    const { name, value } = event.target;
    setFilters(prev => ({ ...prev, [name]: value }));
  }

  function closePath() {
    routeRequest.current?.abort();
    setSelectedBinPath(null);
  }

  async function handleShowPath(bin) {
    routeRequest.current?.abort();
    const request = new AbortController();
    routeRequest.current = request;
    setSelectedBinPath(bin);
    setRouteGeometry(null);
    setRoutingError('');
    const [lng, lat] = bin.location.coordinates;
    if (getDistanceKm(resolvedLocation.latitude, resolvedLocation.longitude, lat, lng) < 0.01) {
      setRoutingLoading(false);
      return;
    }
    setRoutingLoading(true);
    try {
      const start = resolvedLocation.longitude + ',' + resolvedLocation.latitude;
      const response = await fetch('https://router.project-osrm.org/route/v1/driving/' + start + ';' + lng + ',' + lat + '?overview=full&geometries=geojson',
        { signal: AbortSignal.any([request.signal, AbortSignal.timeout(10000)]) });
      if (!response.ok) throw new Error();
      const data = await response.json();
      const points = data.routes?.[0]?.geometry?.coordinates;
      if (!points?.length) throw new Error();
      if (!request.signal.aborted) setRouteGeometry(points.map(([x,y]) => [y,x]));
    } catch {
      if (!request.signal.aborted) setRoutingError('Road directions are unavailable. The map shows the start and bin locations.');
    } finally {
      if (!request.signal.aborted) setRoutingLoading(false);
    }
  }

  const getStatusColor = (status) => {
    switch (status) {
      case 'active':
        return 'success';
      case 'full':
        return 'error';
      case 'inactive':
        return 'default';
      default:
        return 'warning';
    }
  };

  const getWasteTypeColor = (wasteType) => {
    const colors = {
      organic: '#4caf50',
      plastic: '#2196f3',
      mixed: '#ff9800',
      hazardous: '#f44336',
      recyclable: '#009688',
    };
    return colors[wasteType] || '#999';
  };

  return (
    <Container maxWidth="lg" sx={{ py: 4 }}>
      <Typography variant="h4" gutterBottom sx={{ fontWeight: 'bold', mb: 3 }}>
        🗑️ Find Waste Bins Near You
      </Typography>

      <Typography variant="body1" sx={{ mb: 3, color: 'text.secondary' }}>
        Enter a place name, address, or area and we will locate the nearest bins for you.
      </Typography>

      {/* Filters */}
      <Card sx={{ boxShadow: 2, mb: 4 }}>
        <CardContent>
          <Grid component="form" onSubmit={event => { event.preventDefault(); search(filters); }} container spacing={2} alignItems="flex-end">
            <Grid item xs={12} sm={6} md={4}>
              <TextField
                fullWidth
                label="Location"
                name="location"
                value={filters.location}
                onChange={handleFilterChange}
                placeholder="e.g. Mylapore or 13.0827, 80.2707"
              />
            </Grid>
            <Grid item xs={12} sm={6} md={4}>
              <TextField
                fullWidth
                label="Number of nearest bins"
                name="nearestCount"
                type="number"
                inputProps={{ min: 1, step: 1 }}
                value={filters.nearestCount}
                onChange={handleFilterChange}
              />
            </Grid>
            <Grid item xs={12} sm={6} md={4}>
              <Button
                fullWidth
                variant="outlined"
                onClick={() => search(filters, true)}
                disabled={loading}
                sx={{ height: '56px' }}
              >
                Use my location
              </Button>
            </Grid>
            <Grid item xs={12} sm={6} md={4}>
              <FormControl fullWidth>
                <InputLabel shrink htmlFor="locator-waste-type">Waste type</InputLabel>
                <Select native notched inputProps={{ id: 'locator-waste-type' }}
                  name="wasteType"
                  value={filters.wasteType}
                  onChange={handleFilterChange}
                  label="Waste Type"
                >
                  <option value="">All Types</option>
                  <option value="organic">Organic</option>
                  <option value="plastic">Plastic</option>
                  <option value="mixed">Mixed</option>
                  <option value="hazardous">Hazardous</option>
                  <option value="recyclable">Recyclable</option>
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12} sm={6} md={4}>
              <Button
                fullWidth
                variant="contained"
                type="submit"
                disabled={loading}
              >
                {loading ? 'Searching...' : 'Search'}
              </Button>
            </Grid>
          </Grid>
          <FormControlLabel control={<Checkbox checked={filters.availableOnly} onChange={e => setFilters(prev => ({ ...prev, availableOnly: e.target.checked }))} />} label="Accepting waste only" />
          {resolvedLocation && (
            <Typography variant="body2" sx={{ mt: 2, color: 'text.secondary' }}>
              Search point: {resolvedLocation.displayName && resolvedLocation.displayName + ' · '}{resolvedLocation.latitude.toFixed(6)}, {resolvedLocation.longitude.toFixed(6)}
            </Typography>
          )}
        </CardContent>
      </Card>

      {error && (
        <Alert severity="error" sx={{ mb: 3 }}>
          {error}
        </Alert>
      )}

      {/* Results */}
      {loading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
          <CircularProgress />
        </Box>
      ) : (
        <Grid container spacing={2}>
          {bins.length > 0 ? (
            bins.map((bin) => (
              <Grid item xs={12} sm={6} md={4} key={bin._id}>
                <Card sx={{ boxShadow: 2, height: '100%' }}>
                  <CardContent>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', mb: 2 }}>
                      <Typography variant="h6" sx={{ fontWeight: 'bold' }}>
                        Bin {bin.binId}
                      </Typography>
                      <Chip
                        label={bin.status}
                        color={getStatusColor(bin.status)}
                        size="small"
                      />
                    </Box>

                    <Typography variant="body2" sx={{ mb: 1 }}>
                      <strong>Type:</strong>{' '}
                      <span style={{ color: getWasteTypeColor(bin.wasteType), fontWeight: 'bold' }}>
                        {bin.wasteType}
                      </span>
                    </Typography>
                    <Typography variant="body2" sx={{ mb: 1 }}>
                      <strong>Fill Level:</strong> {Math.floor(bin.currentFillLevel)}%
                    </Typography>
                    <Box sx={{ height: 6, bgcolor: '#e0e0e0', borderRadius: 3, mb: 2, overflow: 'hidden' }}>
                      <Box
                        sx={{
                          height: '100%',
                          width: `${bin.currentFillLevel}%`,
                          bgcolor: bin.currentFillLevel > 80 ? '#f44336' : bin.currentFillLevel > 50 ? '#ff9800' : '#4caf50',
                        }}
                      />
                    </Box>

                    <Typography variant="body2" sx={{ mb: 1 }}>
                      <strong>Capacity:</strong> {bin.capacity} L
                    </Typography>
                    <Typography variant="body2" sx={{ mb: 2 }}>
                      <strong>Location:</strong> {bin.address?.street}, {bin.address?.city}
                    </Typography>

                    <Typography variant="body2" sx={{ mb: 2 }}>
                      <strong>Coordinates:</strong> {bin.location?.coordinates?.[1]?.toFixed?.(6) ?? bin.location?.coordinates?.[1]}, {bin.location?.coordinates?.[0]?.toFixed?.(6) ?? bin.location?.coordinates?.[0]}
                    </Typography>
                    
                    {bin.distance !== undefined && (
                      <Typography variant="body2" sx={{ mb: 2, color: 'primary.main', fontWeight: 'bold' }}>
                        <strong>Straight-line distance:</strong> {bin.distance.toFixed(2)} km
                      </Typography>
                    )}

                    {bin.currentFillLevel >= 85 && (
                      <Alert severity="warning" sx={{ mb: 2 }}>
                        This bin needs collection soon!
                      </Alert>
                    )}

                    <Button
                      variant="outlined"
                      size="small"
                      sx={{ mt: 1, width: '100%', borderColor: 'primary.main', color: 'primary.main' }}
                      onClick={() => handleShowPath(bin)}
                      disabled={!resolvedLocation}
                    >
                      Show Path
                    </Button>
                  </CardContent>
                </Card>
              </Grid>
            ))
          ) : (
            <Grid item xs={12}>
              {resolvedLocation && <Alert severity="info">No bins match these filters. Try another waste type or clear “Accepting waste only”, then search again.</Alert>}
            </Grid>
          )}
        </Grid>
      )}

      {/* Path Dialog */}
      <Dialog
        open={Boolean(selectedBinPath)}
        onClose={closePath}
        maxWidth="md"
        fullWidth
      >
        <DialogTitle sx={{ fontWeight: 'bold' }}>
          Route to Bin {selectedBinPath?.binId}
        </DialogTitle>
        <DialogContent dividers>
          {routingLoading && <Typography role="status">Finding road directions…</Typography>}
          {routingError && <Alert severity="info">{routingError}</Alert>}
          {selectedBinPath?.distance < 0.01 && <Alert severity="info">This bin is at the search point.</Alert>}
          {selectedBinPath && resolvedLocation && (
            <Box sx={{ height: 400, width: '100%', borderRadius: 1, overflow: 'hidden' }}>
              <MapContainer
                center={[resolvedLocation.latitude, resolvedLocation.longitude]}
                zoom={12}
                scrollWheelZoom={true}
                style={{ height: '100%', width: '100%' }}
              >
                <TileLayer
                  attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                  url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                />
                <FitBounds points={[[resolvedLocation.latitude, resolvedLocation.longitude], ...(routeGeometry || []), [...selectedBinPath.location.coordinates].reverse()]} />
                <Marker icon={originIcon} position={[resolvedLocation.latitude, resolvedLocation.longitude]}>
                  <Popup>Your Search Location</Popup>
                </Marker>
                <Marker icon={binIcon} position={[selectedBinPath.location.coordinates[1], selectedBinPath.location.coordinates[0]]}>
                  <Popup>Waste Bin: {selectedBinPath.wasteType}</Popup>
                </Marker>
                {routeGeometry && <Polyline positions={routeGeometry} color="#1b5e20" weight={6} opacity={0.8} />}
              </MapContainer>
            </Box>
          )}
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          {selectedBinPath && resolvedLocation && <Button component="a" target="_blank" rel="noopener noreferrer"
            href={'https://www.google.com/maps/dir/?api=1&origin=' + resolvedLocation.latitude + ',' + resolvedLocation.longitude + '&destination=' + [...selectedBinPath.location.coordinates].reverse().join(',')}>Open directions</Button>}
          <Button onClick={closePath} color="inherit" variant="outlined">
            Close Map
          </Button>
        </DialogActions>
      </Dialog>
    </Container>
  );
};

export default BinsNearMe;
