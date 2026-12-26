import { useEffect, useRef, useState } from 'react';
import { Platform, Text, View } from 'react-native';

type RouteInfo = {
  distanceKm: number;
  durationMin: number;
};

type LiveMapProps = {
  pickup?: string;
  destination?: string;
  onRouteChange?: (info: RouteInfo | null) => void;
};

declare global {
  interface Window {
    L?: any;
  }
}

const DEFAULT_CENTER: [number, number] = [10.692, -70.996]; // Mene de Mauroa

function loadLeaflet(): Promise<any> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined') return reject(new Error('No window'));
    if (window.L) return resolve(window.L);

    if (!document.getElementById('leaflet-css')) {
      const link = document.createElement('link');
      link.id = 'leaflet-css';
      link.rel = 'stylesheet';
      link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
      document.head.appendChild(link);
    }

    const existingScript = document.getElementById('leaflet-js') as HTMLScriptElement | null;
    if (existingScript) {
      existingScript.addEventListener('load', () => resolve(window.L));
      existingScript.addEventListener('error', reject);
      return;
    }

    const script = document.createElement('script');
    script.id = 'leaflet-js';
    script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
    script.async = true;
    script.onload = () => resolve(window.L);
    script.onerror = reject;
    document.body.appendChild(script);
  });
}

export default function LiveMap({ pickup, destination, onRouteChange }: LiveMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<any>(null);
  const layerGroupRef = useRef<any>(null);
  const [ready, setReady] = useState(false);
  const [routeLabel, setRouteLabel] = useState<string | null>(null);

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    let active = true;
    loadLeaflet()
      .then(() => {
        if (active) setReady(true);
      })
      .catch(() => {
        if (active) setReady(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'web' || !ready || !containerRef.current || !window.L) return;

    if (!mapRef.current) {
      mapRef.current = window.L.map(containerRef.current).setView(DEFAULT_CENTER, 12);
      window.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© OpenStreetMap',
      }).addTo(mapRef.current);
      layerGroupRef.current = window.L.layerGroup().addTo(mapRef.current);
    }

    setTimeout(() => mapRef.current?.invalidateSize?.(), 150);
  }, [ready]);

  useEffect(() => {
    if (Platform.OS !== 'web' || !ready || !mapRef.current || !layerGroupRef.current || !window.L) {
      return;
    }

    const controller = new AbortController();
    const L = window.L;
    const group = layerGroupRef.current;

    const geocode = async (query: string): Promise<[number, number] | null> => {
      const q = query.trim();
      if (q.length < 3) return null;
      const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=ve&q=${encodeURIComponent(
        `${q}, Venezuela`
      )}`;
      const res = await fetch(url, { signal: controller.signal });
      if (!res.ok) return null;
      const data = await res.json();
      if (!Array.isArray(data) || data.length === 0) return null;
      return [Number(data[0].lat), Number(data[0].lon)];
    };

    const drawRoute = async () => {
      group.clearLayers();
      setRouteLabel(null);
      onRouteChange?.(null);

      try {
        const originCoords = await geocode(pickup ?? '');
        const destCoords = await geocode(destination ?? '');

        if (originCoords) {
          L.circleMarker(originCoords, { radius: 8, color: '#22C55E', fillOpacity: 1 })
            .bindPopup(`Origen: ${pickup}`)
            .addTo(group);
          mapRef.current.setView(originCoords, 13);
        }

        if (destCoords) {
          L.circleMarker(destCoords, { radius: 8, color: '#EF4444', fillOpacity: 1 })
            .bindPopup(`Destino: ${destination}`)
            .addTo(group);
        }

        if (originCoords && destCoords) {
          const routeUrl = `https://router.project-osrm.org/route/v1/driving/${originCoords[1]},${originCoords[0]};${destCoords[1]},${destCoords[0]}?overview=full&geometries=geojson`;
          const res = await fetch(routeUrl, { signal: controller.signal });
          if (!res.ok) return;
          const data = await res.json();
          const route = data?.routes?.[0];
          if (!route?.geometry?.coordinates) return;

          const latLngs = route.geometry.coordinates.map(([lng, lat]: [number, number]) => [lat, lng]);
          const line = L.polyline(latLngs, { color: '#38BDF8', weight: 5 }).addTo(group);
          mapRef.current.fitBounds(line.getBounds(), { padding: [24, 24] });

          const distanceKm = Number((route.distance / 1000).toFixed(2));
          const durationMin = Math.max(1, Math.round(route.duration / 60));
          setRouteLabel(`${distanceKm} km · ~${durationMin} min`);
          onRouteChange?.({ distanceKm, durationMin });
        }
      } catch (err: any) {
        if (err?.name !== 'AbortError') {
          console.error('Error trazando ruta:', err);
        }
      }
    };

    const timer = setTimeout(drawRoute, 450);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [ready, pickup, destination, onRouteChange]);

  if (Platform.OS !== 'web') return <View style={{ height: 220 }} />;

  return (
    <View style={{ marginTop: 6 }}>
      <View style={{ height: 240, borderRadius: 14, overflow: 'hidden', backgroundColor: '#0F2342' }}>
        <div ref={containerRef} style={{ width: '100%', height: '100%' }} />
      </View>
      {routeLabel && (
        <Text style={{ color: '#93C5FD', fontSize: 12, marginTop: 6 }}>
          Ruta estimada: {routeLabel}
        </Text>
      )}
    </View>
  );
}