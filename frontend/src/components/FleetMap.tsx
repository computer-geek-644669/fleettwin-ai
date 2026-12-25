import React, { useEffect, useRef, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import {
  TruckItem,
  RouteItem,
  DisruptionItem,
  LiveTruckTelemetry,
  RouteGeometryMap,
} from '../types';
import { fetchLiveState, fetchRouteGeometries, controlLiveTracker } from '../api';
import {
  Layers,
  AlertCircle,
  RefreshCw,
  ZoomIn,
  ZoomOut,
  Play,
  Pause,
  Crosshair,
  Sun,
  Moon,
  Navigation,
  Gauge,
  GitBranch,
  Info,
  Radio,
  X,
  Box,
  Compass,
} from 'lucide-react';

interface FleetMapProps {
  trucks: TruckItem[];
  routes?: RouteItem[];
  disruptions?: DisruptionItem[];
  selectedTruckId?: string | null;
  onSelectTruck: (truck: TruckItem) => void;
}

type MapStyleKey = 'street' | 'dark' | 'osm';

// Verified reachable free vector & raster styles (NO API keys required)
const OSM_RASTER_STYLE: maplibregl.StyleSpecification = {
  version: 8,
  sources: {
    osm: {
      type: 'raster',
      tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
      tileSize: 256,
      attribution: '© OpenStreetMap contributors',
    },
  },
  layers: [
    {
      id: 'osm-tiles',
      type: 'raster',
      source: 'osm',
      minzoom: 0,
      maxzoom: 19,
    },
  ],
};

const STYLE_URLS: Record<MapStyleKey, string | maplibregl.StyleSpecification> = {
  street: 'https://tiles.openfreemap.org/styles/liberty', // Google Maps / Rapido look + 3D buildings
  dark: 'https://tiles.openfreemap.org/styles/fiord', // Deep navy 3D night navigation look
  osm: OSM_RASTER_STYLE, // Classic OpenStreetMap fallback
};

const SRC_BASE_ROUTES = 'ft-base-routes';
const SRC_ALT_ROUTES = 'ft-alt-routes';
const SRC_TRAVELED = 'ft-traveled-routes';
const SRC_REMAINING = 'ft-remaining-routes';

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpAngle(a: number, b: number, t: number): number {
  const diff = ((((b - a) % 360) + 540) % 360) - 180;
  return (a + diff * t + 360) % 360;
}

/** Crisp top-down 3D-shaded freight truck marker (rotates smoothly by heading angle) */
function build3DTruckMarkerHtml(
  truckId: string,
  heading: number,
  speed: number,
  isDelayed: boolean,
  isAvailable: boolean,
  isFollowed: boolean,
  isPhoneGps: boolean
): string {
  const bodyColor = isDelayed ? '#EF4444' : isAvailable ? '#2563EB' : '#059669';
  const cabColor = isDelayed ? '#FCA5A5' : isAvailable ? '#93C5FD' : '#6EE7B7';
  const halo = isDelayed
    ? '0 0 0 8px rgba(239,68,68,0.28), 0 8px 18px rgba(0,0,0,0.45)'
    : isFollowed
    ? '0 0 0 8px rgba(6,182,212,0.38), 0 8px 20px rgba(0,0,0,0.5)'
    : '0 6px 14px rgba(0,0,0,0.45)';
  const speedText = isDelayed ? 'STOPPED' : isAvailable ? 'YARD' : `${Math.round(speed)} km/h`;
  const gpsDot = isPhoneGps
    ? '<span style="width:6px;height:6px;border-radius:9999px;background:#22d3ee;display:inline-block;box-shadow:0 0 6px #22d3ee;"></span>'
    : '';

  return `
    <div style="display:flex;flex-direction:column;align-items:center;cursor:pointer;user-select:none;">
      <div style="background:rgba(7,13,30,0.92);color:#fff;font-size:10px;font-weight:700;padding:2px 7px;border-radius:9999px;border:1.5px solid ${bodyColor};white-space:nowrap;margin-bottom:4px;display:flex;align-items:center;gap:4px;box-shadow:0 3px 10px rgba(0,0,0,0.45);letter-spacing:0.01em;">
        ${gpsDot}<span>${truckId}</span>
        <span style="color:${isDelayed ? '#fca5a5' : '#67e8f9'};font-weight:700;font-size:9px;">${speedText}</span>
      </div>
      <div style="width:42px;height:42px;border-radius:9999px;background:rgba(255,255,255,0.94);display:flex;align-items:center;justify-content:center;box-shadow:${halo};border:2px solid ${bodyColor};position:relative;">
        <div class="truck-heading-arrow" style="width:30px;height:30px;display:flex;align-items:center;justify-content:center;transform:rotate(${heading}deg);">
          <svg width="26" height="26" viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">
            <!-- Soft headlight cone -->
            ${!isAvailable && !isDelayed ? '<path d="M11 6L6 0H30L25 6H11Z" fill="rgba(250,204,21,0.38)"/>' : ''}
            <!-- Trailer shadow -->
            <rect x="11" y="13" width="14" height="19" rx="2.5" fill="rgba(15,23,42,0.22)" transform="translate(1.2,1.2)"/>
            <!-- Trailer body -->
            <rect x="10.5" y="13" width="15" height="18" rx="2.5" fill="${bodyColor}" stroke="#ffffff" stroke-width="1.2"/>
            <!-- Roof rib lines -->
            <line x1="13.5" y1="16" x2="13.5" y2="28" stroke="rgba(255,255,255,0.35)" stroke-width="1"/>
            <line x1="18" y1="15.5" x2="18" y2="28.5" stroke="rgba(255,255,255,0.35)" stroke-width="1"/>
            <line x1="22.5" y1="16" x2="22.5" y2="28" stroke="rgba(255,255,255,0.35)" stroke-width="1"/>
            <!-- Cab -->
            <path d="M11.5 12V7.5C11.5 5.8 12.8 4.5 14.5 4.5H21.5C23.2 4.5 24.5 5.8 24.5 7.5V12H11.5Z" fill="${bodyColor}" stroke="#ffffff" stroke-width="1.2"/>
            <!-- Windshield -->
            <path d="M13.2 7.4C13.2 6.8 13.7 6.3 14.3 6.3H21.7C22.3 6.3 22.8 6.8 22.8 7.4V9.6H13.2V7.4Z" fill="${cabColor}"/>
            <!-- Front indicator arrow -->
            <circle cx="13.5" cy="5.2" r="1.1" fill="#FEF08A"/>
            <circle cx="22.5" cy="5.2" r="1.1" fill="#FEF08A"/>
          </svg>
        </div>
      </div>
    </div>
  `;
}

function emptyFeatureCollection(): GeoJSON.FeatureCollection {
  return { type: 'FeatureCollection', features: [] };
}

function ensureRouteLayers(map: maplibregl.Map, isDark: boolean) {
  const ensureSource = (id: string) => {
    if (!map.getSource(id)) {
      map.addSource(id, { type: 'geojson', data: emptyFeatureCollection() });
    }
  };

  ensureSource(SRC_BASE_ROUTES);
  ensureSource(SRC_ALT_ROUTES);
  ensureSource(SRC_TRAVELED);
  ensureSource(SRC_REMAINING);

  // Add subtle 3D extruded buildings if the vector style provides openmaptiles source
  if (map.getSource('openmaptiles') && !map.getLayer('ft-3d-buildings')) {
    try {
      const styleLayers = map.getStyle()?.layers || [];
      const firstSymbol = styleLayers.find((l: any) => l.type === 'symbol')?.id;
      map.addLayer(
        {
          id: 'ft-3d-buildings',
          source: 'openmaptiles',
          'source-layer': 'building',
          type: 'fill-extrusion',
          minzoom: 12,
          paint: {
            'fill-extrusion-color': isDark ? '#1e293b' : '#d6dce5',
            'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 12],
            'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
            'fill-extrusion-opacity': isDark ? 0.78 : 0.72,
          },
        },
        firstSymbol
      );
    } catch {
      // Style may already have 3D buildings or omit building source-layer
    }
  }

  // Base highways (casing + fill)
  if (!map.getLayer('ft-base-casing')) {
    map.addLayer({
      id: 'ft-base-casing',
      type: 'line',
      source: SRC_BASE_ROUTES,
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: {
        'line-color': isDark ? '#020617' : '#1e3a8a',
        'line-width': 7,
        'line-opacity': isDark ? 0.65 : 0.25,
      },
    });
  }
  if (!map.getLayer('ft-base-line')) {
    map.addLayer({
      id: 'ft-base-line',
      type: 'line',
      source: SRC_BASE_ROUTES,
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: {
        'line-color': isDark ? '#38bdf8' : '#3b82f6',
        'line-width': 4,
        'line-opacity': 0.35,
      },
    });
  }

  // Alternative Bypass (dashed cyan)
  if (!map.getLayer('ft-alt-line')) {
    map.addLayer({
      id: 'ft-alt-line',
      type: 'line',
      source: SRC_ALT_ROUTES,
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: {
        'line-color': '#06b6d4',
        'line-width': 4,
        'line-dasharray': [2, 2],
        'line-opacity': 0.85,
      },
    });
  }

  // Traveled route segment (muted gray)
  if (!map.getLayer('ft-traveled-line')) {
    map.addLayer({
      id: 'ft-traveled-line',
      type: 'line',
      source: SRC_TRAVELED,
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: {
        'line-color': isDark ? '#64748b' : '#94a3b8',
        'line-width': 5,
        'line-opacity': 0.8,
      },
    });
  }

  // Remaining route segment (bright Google Maps blue / cyan / red)
  if (!map.getLayer('ft-remaining-casing')) {
    map.addLayer({
      id: 'ft-remaining-casing',
      type: 'line',
      source: SRC_REMAINING,
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: {
        'line-color': '#0f172a',
        'line-width': ['case', ['==', ['get', 'focused'], true], 9, 7],
        'line-opacity': 0.4,
      },
    });
  }
  if (!map.getLayer('ft-remaining-line')) {
    map.addLayer({
      id: 'ft-remaining-line',
      type: 'line',
      source: SRC_REMAINING,
      layout: { 'line-join': 'round', 'line-cap': 'round' },
      paint: {
        'line-color': [
          'case',
          ['==', ['get', 'delayed'], true],
          '#ef4444',
          ['==', ['get', 'alt'], true],
          '#06b6d4',
          '#1a73e8',
        ],
        'line-width': ['case', ['==', ['get', 'focused'], true], 6, 4.5],
        'line-opacity': 0.96,
      },
    });
  }
}

export const FleetMap: React.FC<FleetMapProps> = ({
  trucks,
  routes = [],
  disruptions = [],
  selectedTruckId,
  onSelectTruck,
}) => {
  const navigate = useNavigate();
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const truckMarkersRef = useRef<Record<string, maplibregl.Marker>>({});
  const disruptionMarkersRef = useRef<maplibregl.Marker[]>([]);
  const animStateRef = useRef<
    Record<
      string,
      {
        startLat: number;
        startLng: number;
        startHeading: number;
        targetLat: number;
        targetLng: number;
        targetHeading: number;
        curLat: number;
        curLng: number;
        curHeading: number;
        startTime: number;
        duration: number;
      }
    >
  >({});
  const rafRef = useRef<number | null>(null);
  const followTruckRef = useRef<string | null>(null);
  const autoRotateRef = useRef<boolean>(false);

  const [mapReady, setMapReady] = useState(false);
  const [styleError, setStyleError] = useState(false);
  const [mapStyle, setMapStyle] = useState<MapStyleKey>('street');
  const [is3D, setIs3D] = useState<boolean>(true);
  const [autoRotate, setAutoRotate] = useState<boolean>(false);
  const [geometries, setGeometries] = useState<RouteGeometryMap>({});
  const [liveMap, setLiveMap] = useState<Record<string, LiveTruckTelemetry>>({});
  const [isRunning, setIsRunning] = useState<boolean>(true);
  const [speedMultiplier, setSpeedMultiplier] = useState<number>(2);
  const [wsConnected, setWsConnected] = useState<boolean>(false);
  const [followTruckId, setFollowTruckId] = useState<string | null>(null);
  const [hudTruckId, setHudTruckId] = useState<string | null>(null);

  followTruckRef.current = followTruckId;
  autoRotateRef.current = autoRotate;

  // Load real road-snapped geometries (cached locally in backend)
  useEffect(() => {
    fetchRouteGeometries()
      .then((geo) => setGeometries(geo))
      .catch(() => {});
  }, []);

  // Connect live WebSocket stream with automatic reconnect & polling fallback
  useEffect(() => {
    let ws: WebSocket | null = null;
    let reconnectTimer: number | null = null;
    let pollTimer: number | null = null;
    let closed = false;

    const applySnapshot = (snap: any) => {
      if (!snap || !Array.isArray(snap.trucks)) return;
      const now = performance.now();
      const next: Record<string, LiveTruckTelemetry> = {};
      snap.trucks.forEach((t: LiveTruckTelemetry) => {
        next[t.truck_id] = t;
        const prev = animStateRef.current[t.truck_id];
        if (!prev) {
          animStateRef.current[t.truck_id] = {
            startLat: t.lat,
            startLng: t.lng,
            startHeading: t.heading,
            targetLat: t.lat,
            targetLng: t.lng,
            targetHeading: t.heading,
            curLat: t.lat,
            curLng: t.lng,
            curHeading: t.heading,
            startTime: now,
            duration: 1450,
          };
        } else {
          // Smoothly glide from current visual position to new GPS coordinate
          animStateRef.current[t.truck_id] = {
            startLat: prev.curLat,
            startLng: prev.curLng,
            startHeading: prev.curHeading,
            targetLat: t.lat,
            targetLng: t.lng,
            targetHeading: t.heading,
            curLat: prev.curLat,
            curLng: prev.curLng,
            curHeading: prev.curHeading,
            startTime: now,
            duration: 1450,
          };
        }
      });
      setLiveMap(next);
      if (typeof snap.is_running === 'boolean') setIsRunning(snap.is_running);
      if (typeof snap.speed_multiplier === 'number') setSpeedMultiplier(snap.speed_multiplier);
    };

    const startPoll = () => {
      if (pollTimer) return;
      pollTimer = window.setInterval(() => {
        fetchLiveState().then(applySnapshot).catch(() => {});
      }, 2000);
    };

    const stopPoll = () => {
      if (pollTimer) {
        window.clearInterval(pollTimer);
        pollTimer = null;
      }
    };

    fetchLiveState().then(applySnapshot).catch(() => {});

    const connect = () => {
      if (closed) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      try {
        ws = new WebSocket(`${proto}//${window.location.host}/ws/fleet`);
      } catch {
        setWsConnected(false);
        startPoll();
        return;
      }
      ws.onopen = () => {
        setWsConnected(true);
        stopPoll();
      };
      ws.onmessage = (ev) => {
        try {
          applySnapshot(JSON.parse(ev.data));
        } catch {}
      };
      ws.onclose = () => {
        setWsConnected(false);
        startPoll();
        if (!closed) reconnectTimer = window.setTimeout(connect, 3000);
      };
      ws.onerror = () => ws?.close();
    };

    connect();
    return () => {
      closed = true;
      stopPoll();
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      ws?.close();
    };
  }, []);

  // Push GeoJSON route data into MapLibre sources
  const syncRouteGeoJson = useCallback(() => {
    const map = mapRef.current;
    if (!map || !map.isStyleLoaded()) return;

    ensureRouteLayers(map, mapStyle === 'dark');

    const baseFeatures: GeoJSON.Feature[] = [];
    const altFeatures: GeoJSON.Feature[] = [];
    const traveledFeatures: GeoJSON.Feature[] = [];
    const remainingFeatures: GeoJSON.Feature[] = [];

    const hasGeo = Object.keys(geometries).length > 0;
    if (hasGeo) {
      Object.entries(geometries).forEach(([rid, geo]) => {
        if (!geo.points || geo.points.length < 2) return;
        const coords = geo.points.map(([lat, lng]) => [lng, lat]);
        const isAlt = rid.endsWith('-ALT');
        const truckOnAlt = Object.values(liveMap).some((t) => t.route_id === rid);

        if (isAlt && !truckOnAlt) {
          altFeatures.push({
            type: 'Feature',
            properties: { id: rid },
            geometry: { type: 'LineString', coordinates: coords },
          });
        } else {
          baseFeatures.push({
            type: 'Feature',
            properties: { id: rid },
            geometry: { type: 'LineString', coordinates: coords },
          });
        }
      });

      Object.values(liveMap).forEach((st) => {
        if (st.is_available || !st.route_id) return;
        const geo = geometries[st.route_id];
        if (!geo || geo.points.length < 2) return;
        const splitIdx = Math.max(0, Math.min(geo.points.length - 2, st.segment_index || 0));
        const traveled = [...geo.points.slice(0, splitIdx + 1), [st.lat, st.lng]].map(
          ([lat, lng]) => [lng, lat]
        );
        const remaining = [[st.lat, st.lng], ...geo.points.slice(splitIdx + 1)].map(
          ([lat, lng]) => [lng, lat]
        );
        const focused = followTruckId === st.truck_id || hudTruckId === st.truck_id;

        if (traveled.length >= 2) {
          traveledFeatures.push({
            type: 'Feature',
            properties: { truck_id: st.truck_id },
            geometry: { type: 'LineString', coordinates: traveled },
          });
        }
        if (remaining.length >= 2) {
          remainingFeatures.push({
            type: 'Feature',
            properties: {
              truck_id: st.truck_id,
              delayed: st.is_delayed,
              alt: Boolean(st.is_alternative),
              focused,
            },
            geometry: { type: 'LineString', coordinates: remaining },
          });
        }
      });
    } else {
      routes.forEach((route) => {
        if (route.waypoints && route.waypoints.length > 1) {
          baseFeatures.push({
            type: 'Feature',
            properties: { id: route.id },
            geometry: {
              type: 'LineString',
              coordinates: route.waypoints.map(([lat, lng]) => [lng, lat]),
            },
          });
        }
      });
    }

    (map.getSource(SRC_BASE_ROUTES) as maplibregl.GeoJSONSource | undefined)?.setData({
      type: 'FeatureCollection',
      features: baseFeatures,
    });
    (map.getSource(SRC_ALT_ROUTES) as maplibregl.GeoJSONSource | undefined)?.setData({
      type: 'FeatureCollection',
      features: altFeatures,
    });
    (map.getSource(SRC_TRAVELED) as maplibregl.GeoJSONSource | undefined)?.setData({
      type: 'FeatureCollection',
      features: traveledFeatures,
    });
    (map.getSource(SRC_REMAINING) as maplibregl.GeoJSONSource | undefined)?.setData({
      type: 'FeatureCollection',
      features: remainingFeatures,
    });
  }, [geometries, liveMap, routes, mapStyle, followTruckId, hudTruckId]);

  // Initialize MapLibre GL 3D map once
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: mapContainerRef.current,
      style: STYLE_URLS.street,
      center: [78.85, 12.65], // Centered over Tamil Nadu / Karnataka / Bay of Bengal
      zoom: 6.4,
      pitch: 38, // Attractive 3D tilted overview right on load!
      bearing: -6,
      maxPitch: 70,
      canvasContextAttributes: { antialias: true },
    });

    map.addControl(new maplibregl.AttributionControl({ compact: true }), 'bottom-left');

    map.on('load', () => {
      setStyleError(false);
      setMapReady(true);
    });

    map.on('style.load', () => {
      setStyleError(false);
      ensureRouteLayers(map, false);
      setMapReady(true);
    });

    map.on('error', () => {
      // Only fall back to OSM raster if vector style completely fails to load
      if (!map.isStyleLoaded()) {
        setStyleError(true);
      }
    });

    mapRef.current = map;
    const resizeTimer = window.setTimeout(() => map.resize(), 180);

    return () => {
      window.clearTimeout(resizeTimer);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      Object.values(truckMarkersRef.current).forEach((m) => m.remove());
      truckMarkersRef.current = {};
      disruptionMarkersRef.current.forEach((m) => m.remove());
      disruptionMarkersRef.current = [];
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Automatically fallback from vector style to classic OSM raster if style error persists
  useEffect(() => {
    if (styleError && mapStyle !== 'osm' && mapRef.current) {
      mapRef.current.setStyle(OSM_RASTER_STYLE);
      setMapStyle('osm');
    }
  }, [styleError, mapStyle]);

  // Switch map styles (Street Liberty 3D / Fiord Dark 3D / OSM Classic)
  const handleSwitchStyle = (next: MapStyleKey) => {
    const map = mapRef.current;
    if (!map || next === mapStyle) return;
    setMapStyle(next);
    setStyleError(false);
    map.setStyle(STYLE_URLS[next]);
    map.once('style.load', () => {
      ensureRouteLayers(map, next === 'dark');
      syncRouteGeoJson();
    });
  };

  // Sync GeoJSON layers whenever routes/live state change
  useEffect(() => {
    if (mapReady) {
      syncRouteGeoJson();
    }
  }, [mapReady, syncRouteGeoJson]);

  // Update disruption pulsing markers
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    disruptionMarkersRef.current.forEach((m) => m.remove());
    disruptionMarkersRef.current = [];

    disruptions.forEach((d) => {
      if (d.status !== 'Active') return;
      const el = document.createElement('div');
      el.className = 'custom-pulse-marker';
      el.innerHTML = `
        <div class="relative flex items-center justify-center cursor-pointer" style="width:44px;height:44px;">
          <span class="animate-ping absolute inline-flex h-11 w-11 rounded-full bg-rose-500 opacity-70"></span>
          <span class="relative inline-flex rounded-full h-7 w-7 bg-rose-600 border-2 border-white text-xs text-white font-black items-center justify-center shadow-xl">!</span>
        </div>
      `;
      const popup = new maplibregl.Popup({ offset: 22 }).setHTML(`
        <div style="font-family:sans-serif;min-width:190px;">
          <div style="font-weight:800;color:#fca5a5;font-size:13px;">🚨 ${d.disruption_type}</div>
          <div style="font-size:12px;font-weight:600;margin-top:3px;color:#fff;">${d.location_name}</div>
          <div style="font-size:11px;color:#cbd5e1;margin-top:3px;">Truck: <strong>${d.truck_id}</strong> · Delay: <strong style="color:#fb7185;">+${d.delay_minutes} min</strong></div>
          <div style="font-size:10px;color:#94a3b8;margin-top:4px;line-height:1.35;">${d.description || ''}</div>
        </div>
      `);
      const marker = new maplibregl.Marker({ element: el, anchor: 'center' })
        .setLngLat([d.lng, d.lat])
        .setPopup(popup)
        .addTo(map);
      disruptionMarkersRef.current.push(marker);
    });
  }, [disruptions]);

  // Create / refresh 3D truck marker visuals (smoothly updated via rAF below)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const seen = new Set<string>();
    trucks.forEach((truck) => {
      seen.add(truck.id);
      const live = liveMap[truck.id];
      const anim = animStateRef.current[truck.id];
      const lat = anim ? anim.curLat : live ? live.lat : truck.current_lat;
      const lng = anim ? anim.curLng : live ? live.lng : truck.current_lng;
      const heading = anim ? anim.curHeading : live ? live.heading : 0;
      const speed = live ? live.speed_kmph : 0;
      const isDelayed = live
        ? live.is_delayed
        : truck.status === 'Delayed' || truck.status === 'Disrupted';
      const isAvailable = live
        ? live.is_available
        : truck.status === 'Available' || truck.status === 'Idle';
      const isFollowed = followTruckId === truck.id || selectedTruckId === truck.id;
      const isPhoneGps = live?.source === 'Live Phone GPS';

      const html = build3DTruckMarkerHtml(
        truck.id,
        heading,
        speed,
        isDelayed,
        isAvailable,
        isFollowed,
        isPhoneGps
      );

      const existing = truckMarkersRef.current[truck.id];
      if (existing) {
        const el = existing.getElement();
        el.innerHTML = html;
        el.style.zIndex = isDelayed ? '40' : isFollowed ? '35' : '20';
      } else {
        const el = document.createElement('div');
        el.className = 'truck-marker-icon';
        el.innerHTML = html;
        el.style.zIndex = isDelayed ? '40' : isFollowed ? '35' : '20';
        el.addEventListener('click', (e) => {
          e.stopPropagation();
          setHudTruckId(truck.id);
          setFollowTruckId(truck.id);
          const targetAnim = animStateRef.current[truck.id];
          const cLat = targetAnim?.curLat ?? lat;
          const cLng = targetAnim?.curLng ?? lng;
          map.flyTo({
            center: [cLng, cLat],
            zoom: Math.max(map.getZoom(), 11.2),
            pitch: is3D ? 56 : 0,
            duration: 900,
          });
        });

        const marker = new maplibregl.Marker({ element: el, anchor: 'bottom' })
          .setLngLat([lng, lat])
          .addTo(map);
        truckMarkersRef.current[truck.id] = marker;
      }
    });

    Object.keys(truckMarkersRef.current).forEach((id) => {
      if (!seen.has(id)) {
        truckMarkersRef.current[id].remove();
        delete truckMarkersRef.current[id];
      }
    });
  }, [trucks, liveMap, followTruckId, selectedTruckId, is3D]);

  // 60fps smooth gliding animation loop (Rapido / Google Maps style)
  useEffect(() => {
    const animate = (now: number) => {
      const map = mapRef.current;
      Object.entries(animStateRef.current).forEach(([tid, st]) => {
        const t = Math.min(1, (now - st.startTime) / st.duration);
        st.curLat = lerp(st.startLat, st.targetLat, t);
        st.curLng = lerp(st.startLng, st.targetLng, t);
        st.curHeading = lerpAngle(st.startHeading, st.targetHeading, t);

        const marker = truckMarkersRef.current[tid];
        if (marker) {
          marker.setLngLat([st.curLng, st.curLat]);
          const arrow = marker.getElement().querySelector('.truck-heading-arrow') as HTMLElement | null;
          if (arrow) {
            arrow.style.transform = `rotate(${st.curHeading}deg)`;
          }
        }
      });

      // Keep chase camera locked smoothly onto followed truck
      if (map && followTruckRef.current) {
        const target = animStateRef.current[followTruckRef.current];
        if (target) {
          map.setCenter([target.curLng, target.curLat]);
          if (autoRotateRef.current) {
            map.setBearing(target.curHeading);
          }
        }
      }

      rafRef.current = requestAnimationFrame(animate);
    };

    rafRef.current = requestAnimationFrame(animate);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  const handleToggleRunning = useCallback(async () => {
    const next = !isRunning;
    setIsRunning(next);
    try {
      await controlLiveTracker({ is_running: next });
    } catch {
      setIsRunning(!next);
    }
  }, [isRunning]);

  const handleCycleSpeed = useCallback(async () => {
    const next = speedMultiplier === 1 ? 2 : speedMultiplier === 2 ? 5 : 1;
    setSpeedMultiplier(next);
    try {
      await controlLiveTracker({ speed_multiplier: next });
    } catch {
      setSpeedMultiplier(speedMultiplier);
    }
  }, [speedMultiplier]);

  const handleToggle3D = () => {
    const next = !is3D;
    setIs3D(next);
    mapRef.current?.easeTo({ pitch: next ? 54 : 0, duration: 600 });
  };

  const handleFitAll = () => {
    setFollowTruckId(null);
    setAutoRotate(false);
    mapRef.current?.flyTo({
      center: [78.85, 12.65],
      zoom: 6.4,
      pitch: is3D ? 38 : 0,
      bearing: is3D ? -6 : 0,
      duration: 900,
    });
  };

  const handleFollowSelect = (tid: string) => {
    if (!tid) {
      setFollowTruckId(null);
      setHudTruckId(null);
      setAutoRotate(false);
      return;
    }
    setFollowTruckId(tid);
    setHudTruckId(tid);
    const anim = animStateRef.current[tid];
    const live = liveMap[tid];
    const trk = trucks.find((t) => t.id === tid);
    const lat = anim?.curLat ?? live?.lat ?? trk?.current_lat;
    const lng = anim?.curLng ?? live?.lng ?? trk?.current_lng;
    if (lat !== undefined && lng !== undefined) {
      mapRef.current?.flyTo({
        center: [lng, lat],
        zoom: 12.0, // Zoom right into streets, water bodies & 3D buildings!
        pitch: is3D ? 56 : 0,
        bearing: autoRotate && live ? live.heading : 0,
        duration: 1000,
      });
    }
  };

  const hudTruck = hudTruckId ? trucks.find((t) => t.id === hudTruckId) : null;
  const hudLive = hudTruckId ? liveMap[hudTruckId] : null;

  return (
    <div className="relative w-full h-full min-h-[500px] rounded-2xl overflow-hidden border border-borderwarm bg-[#E8ECF0] shadow-card">
      {/* 3D MapLibre Vector Map Canvas */}
      <div ref={mapContainerRef} className="w-full h-full min-h-[500px]" />

      {/* Top-Left Live Status, Playback & Follow Controls */}
      <div className="absolute top-3 left-3 z-10 flex flex-wrap items-center gap-1.5 max-w-[80%]">
        <div
          className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold backdrop-blur-md border shadow-sm ${
            wsConnected
              ? 'bg-[#102320]/95 border-[#1E3F39] text-[#6EE7B7]'
              : 'bg-amber-50/95 border-amber-300 text-amber-800'
          }`}
        >
          <Radio className={`w-3 h-3 ${wsConnected ? 'animate-pulse text-[#34D399]' : ''}`} />
          <span>{wsConnected ? 'LIVE 3D' : 'POLLING'}</span>
        </div>

        {/* Play / Pause + Speed */}
        <div className="flex items-center gap-0.5 bg-white/95 border border-borderwarm rounded-full p-0.5 backdrop-blur-md shadow-sm">
          <button
            onClick={handleToggleRunning}
            className="flex items-center gap-1 px-2 py-1 rounded-full text-[11px] font-bold text-ink hover:bg-[#F6F4EF] transition"
            title={isRunning ? 'Pause live movement' : 'Resume live movement'}
          >
            {isRunning ? (
              <>
                <Pause className="w-3 h-3 text-[#EA580C]" />
                <span className="hidden sm:inline">Pause</span>
              </>
            ) : (
              <>
                <Play className="w-3 h-3 text-[#059669]" />
                <span className="hidden sm:inline">Play</span>
              </>
            )}
          </button>
          <button
            onClick={handleCycleSpeed}
            className="px-2 py-1 rounded-full text-[11px] font-mono font-bold text-[#1D4ED8] hover:bg-[#EFF6FF] transition"
            title="Cycle playback speed"
          >
            {speedMultiplier}×
          </button>
        </div>

        {/* Follow Truck Lock */}
        <div className="flex items-center gap-1.5 bg-white/95 border border-borderwarm rounded-full px-2.5 py-1 backdrop-blur-md shadow-sm">
          <Crosshair className={`w-3.5 h-3.5 ${followTruckId ? 'text-[#EA580C]' : 'text-ink-muted'}`} />
          <select
            value={followTruckId || ''}
            onChange={(e) => handleFollowSelect(e.target.value)}
            className="bg-transparent text-[11px] font-bold text-ink focus:outline-none cursor-pointer"
          >
            <option value="">Follow Truck…</option>
            {trucks.map((t) => (
              <option key={t.id} value={t.id}>
                {t.id} ({t.status})
              </option>
            ))}
          </select>
        </div>

        {followTruckId && (
          <button
            onClick={() => setAutoRotate((r) => !r)}
            className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border backdrop-blur-md shadow-sm transition ${
              autoRotate
                ? 'bg-[#EA580C] text-white border-[#C2410C]'
                : 'bg-white/95 text-ink border-borderwarm hover:bg-[#F6F4EF]'
            }`}
            title="Rotate map camera in direction of travel"
          >
            <Compass className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Nav Cam</span>
          </button>
        )}

        {styleError && (
          <div className="bg-amber-50 border border-amber-300 text-amber-800 text-[10px] font-semibold px-2 py-1 rounded-full backdrop-blur flex items-center gap-1">
            <AlertCircle className="w-3 h-3 text-amber-600" />
            <span>Switched to OSM fallback</span>
          </div>
        )}
      </div>

      {/* Right-Side 3D Camera & Style Controls */}
      <div className="absolute top-3 right-3 z-10 flex flex-col gap-1 bg-white/95 border border-borderwarm rounded-xl p-1 backdrop-blur-md shadow-sm">
        <button
          onClick={handleToggle3D}
          className={`p-1.5 rounded-lg text-[10px] font-black transition flex items-center justify-center ${
            is3D ? 'bg-[#EA580C] text-white' : 'text-ink-soft hover:bg-[#F6F4EF]'
          }`}
          title={is3D ? 'Switch to 2D Top-Down' : 'Switch to 3D Tilted View'}
        >
          <Box className="w-4 h-4" />
        </button>
        <button
          onClick={() =>
            handleSwitchStyle(
              mapStyle === 'street' ? 'dark' : mapStyle === 'dark' ? 'osm' : 'street'
            )
          }
          className="p-1.5 hover:bg-[#F6F4EF] text-[#1D4ED8] rounded-lg transition"
          title={`Map style: ${mapStyle.toUpperCase()} (click to switch)`}
        >
          {mapStyle === 'street' ? (
            <Moon className="w-4 h-4" />
          ) : mapStyle === 'dark' ? (
            <Layers className="w-4 h-4" />
          ) : (
            <Sun className="w-4 h-4" />
          )}
        </button>
        <div className="h-px bg-borderwarm my-0.5" />
        <button
          onClick={() => mapRef.current?.zoomIn()}
          className="p-1.5 hover:bg-[#F6F4EF] text-ink rounded-lg transition"
          title="Zoom In"
        >
          <ZoomIn className="w-4 h-4" />
        </button>
        <button
          onClick={() => mapRef.current?.zoomOut()}
          className="p-1.5 hover:bg-[#F6F4EF] text-ink rounded-lg transition"
          title="Zoom Out"
        >
          <ZoomOut className="w-4 h-4" />
        </button>
        <button
          onClick={handleFitAll}
          className="p-1.5 hover:bg-[#F6F4EF] text-ink rounded-lg transition"
          title="Reset South India 3D View"
        >
          <RefreshCw className="w-4 h-4" />
        </button>
      </div>

      {/* Bottom-Left Legend */}
      <div className="hidden sm:block absolute bottom-7 left-3 z-10 bg-white/95 border border-borderwarm rounded-xl px-3 py-2 text-[10px] backdrop-blur-md shadow-sm">
        <div className="font-bold text-ink mb-1 flex items-center gap-1.5 text-[11px]">
          <Layers className="w-3.5 h-3.5 text-[#EA580C]" />
          <span>
            {mapStyle === 'street'
              ? '3D Street & Highway View'
              : mapStyle === 'dark'
              ? '3D Night Navigation View'
              : 'OpenStreetMap View'}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 text-ink-soft font-medium">
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 inline-block" />
            Moving
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-red-600 inline-block" />
            Stopped
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-blue-600 inline-block" />
            Idle
          </span>
          <span className="flex items-center gap-1">
            <span className="w-3.5 h-1 bg-[#1a73e8] rounded inline-block" />
            Route
          </span>
          <span className="flex items-center gap-1">
            <span className="w-3.5 h-0.5 border-t-2 border-dashed border-cyan-500 inline-block" />
            Bypass
          </span>
        </div>
      </div>

      {/* Bottom-Right Floating Rapido / Google Maps Trip HUD */}
      {hudTruck && (
        <div className="absolute bottom-3 right-3 z-10 w-72 max-w-[92%] rounded-2xl bg-white/95 backdrop-blur-md border border-borderwarm shadow-pop p-3.5 text-xs space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-1.5">
                <span className="font-display font-bold text-ink text-sm">{hudTruck.id}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[9px] font-bold uppercase border ${
                    hudLive?.is_delayed || hudTruck.status === 'Delayed'
                      ? 'bg-red-50 text-red-700 border-red-200'
                      : hudLive?.is_available
                      ? 'bg-blue-50 text-blue-700 border-blue-200'
                      : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  }`}
                >
                  {hudLive?.status || hudTruck.status}
                </span>
              </div>
              <p className="text-[10.5px] text-ink-soft">
                {hudTruck.driver?.name || 'Driver'} · {hudTruck.model}
              </p>
            </div>
            <button
              onClick={() => {
                setHudTruckId(null);
                setFollowTruckId(null);
                setAutoRotate(false);
              }}
              className="p-1 rounded-lg text-ink-muted hover:text-ink hover:bg-[#EDE9DF]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-3 gap-1.5 text-center">
            <div className="p-1.5 rounded-xl bg-[#FAF8F4] border border-borderwarm">
              <div className="text-[9px] text-ink-muted font-semibold flex items-center justify-center gap-0.5">
                <Gauge className="w-2.5 h-2.5 text-[#EA580C]" /> Speed
              </div>
              <div className="font-mono font-bold text-ink text-[11px] mt-0.5 tabular-nums">
                {Math.round(hudLive?.speed_kmph ?? 0)} km/h
              </div>
            </div>
            <div className="p-1.5 rounded-xl bg-[#FAF8F4] border border-borderwarm">
              <div className="text-[9px] text-ink-muted font-semibold flex items-center justify-center gap-0.5">
                <Navigation className="w-2.5 h-2.5 text-[#1D4ED8]" /> Heading
              </div>
              <div className="font-mono font-bold text-ink text-[11px] mt-0.5 tabular-nums">
                {Math.round(hudLive?.heading ?? 0)}°
              </div>
            </div>
            <div className="p-1.5 rounded-xl bg-[#EFF6FF] border border-[#DBEAFE]">
              <div className="text-[9px] text-blue-700 font-semibold">Left</div>
              <div className="font-mono font-bold text-[#1D4ED8] text-[11px] mt-0.5 tabular-nums">
                {hudLive && !hudLive.is_available ? `${hudLive.distance_remaining_km} km` : '--'}
              </div>
            </div>
          </div>

          {hudLive && !hudLive.is_available && hudLive.total_distance_km > 0 && (
            <div className="space-y-1">
              <div className="flex justify-between text-[10px] text-ink-muted font-semibold">
                <span>{hudTruck.origin_name}</span>
                <span className="text-[#EA580C] font-bold tabular-nums">{hudLive.progress_pct}%</span>
                <span>{hudTruck.destination_name.split(' ')[0]}</span>
              </div>
              <div className="w-full h-2 bg-[#EDE9DF] rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-700 ${
                    hudLive.is_delayed ? 'bg-[#DC2626]' : 'bg-gradient-to-r from-[#EA580C] to-[#F59E0B]'
                  }`}
                  style={{ width: `${Math.min(100, Math.max(2, hudLive.progress_pct))}%` }}
                />
              </div>
            </div>
          )}

          <div className="flex items-center justify-between text-[10px] text-ink-muted">
            <span
              className={`font-semibold ${
                hudLive?.source === 'Live Phone GPS' ? 'text-[#1D4ED8]' : 'text-ink-muted'
              }`}
            >
              {hudLive?.source || 'Simulated GPS'}
            </span>
            {hudLive?.eta_mins_remaining != null && (
              <span className="text-emerald-700 font-bold">
                ~{hudLive.eta_mins_remaining}m travel left
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 pt-0.5">
            <button
              onClick={() => onSelectTruck(hudTruck)}
              className="flex-1 py-1.5 rounded-xl bg-[#F6F4EF] hover:bg-[#EDE9DF] border border-borderwarm text-ink font-semibold text-[11px] flex items-center justify-center gap-1 transition"
            >
              <Info className="w-3 h-3" />
              Details
            </button>
            {hudTruck.assigned_shipment_id && (
              <button
                onClick={() => navigate(`/simulator?truck=${encodeURIComponent(hudTruck.id)}`)}
                className="flex-1 py-1.5 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] text-white font-bold text-[11px] flex items-center justify-center gap-1 transition"
              >
                <GitBranch className="w-3 h-3" />
                Simulate
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
