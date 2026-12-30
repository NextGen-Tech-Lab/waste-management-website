import { useEffect, useRef } from 'react';
import { Marker } from 'react-leaflet';

function roadPoint(path, distance) {
  let low = 1;
  let high = path.length - 1;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if (path[middle].distanceKm < distance) low = middle + 1;
    else high = middle;
  }
  const a = path[low - 1];
  const b = path[low];
  const t = (distance - a.distanceKm) / (b.distanceKm - a.distanceKm);
  return [
    a.latitude + t * (b.latitude - a.latitude),
    a.longitude + t * (b.longitude - a.longitude),
  ];
}

export default function RoadTruckMarker({ truck, route, updatedAt, ...props }) {
  const marker = useRef(null);
  const initial = useRef([truck.currentLocation.latitude, truck.currentLocation.longitude]);
  const displayed = useRef(truck.progressKm);
  const previous = useRef(null);
  const timestamp = Date.parse(updatedAt);
  const target = truck.progressKm;
  const path = route?.path;

  useEffect(() => {
    if (!path?.length) return;
    const length = path.at(-1).distanceKm;
    const start = displayed.current;
    const delta = (target - start + length) % length;
    const last = previous.current;
    const duration = last ? timestamp - last.timestamp : 0;
    const animate = last?.path === path && duration > 0 && duration <= 6500 &&
      delta > 0 && delta < 0.12 && truck.status !== 'paused';
    previous.current = { timestamp, path };
    let frame;
    const began = performance.now();
    function draw(now) {
      const t = animate ? Math.min(1, (now - began) / duration) : 1;
      displayed.current = t === 1 ? target : (start + t * delta) % length;
      marker.current?.setLatLng(roadPoint(path, displayed.current));
      if (t < 1) frame = requestAnimationFrame(draw);
    }
    draw(began);
    return () => cancelAnimationFrame(frame);
  }, [timestamp, target, path, truck.status]);

  return <Marker ref={marker} position={initial.current} {...props} />;
}
