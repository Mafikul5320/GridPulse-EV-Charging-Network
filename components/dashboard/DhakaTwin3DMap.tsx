'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Map as MapLibreMap,
  setWorkerUrl,
  type GeoJSONSource,
} from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { Maximize2, Minimize2, Minus, Plus, RotateCcw } from 'lucide-react';
import type {
  StationHealthStatus,
  StationHealthSummary,
} from '@/types/gridpulse';
import {
  renderPrismOverlay,
  type HudExclusionBox,
  type PrismHitBox,
} from '@/lib/map-prism-renderer';

interface DhakaTwin3DMapProps {
  allStations: StationHealthSummary[];
  selectedArea: string;
  selectedStationId: string | null;
  theme: 'dark' | 'light';
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  onExitFullscreen: () => void;
  onFocusStation: (stationId: string) => void;
  onInspectStation: (stationId: string) => void;
}

const CARTO_VECTOR_STYLES: Record<'dark' | 'light', string> = {
  dark: 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json',
  light: 'https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json',
};

const MAPLIBRE_WORKER_URL = '/workers/maplibre-gl-worker.mjs';

const INITIAL_VIEW = {
  center: [90.408, 23.796] as [number, number],
  zoom: 11.3,
  pitch: 54,
  bearing: -12,
};

type RasterFallbackStyle = Exclude<
  Parameters<MapLibreMap['setStyle']>[0],
  string | null
>;

function buildRasterFallbackStyle(theme: 'dark' | 'light'): RasterFallbackStyle {
  const tiles =
    theme === 'dark'
      ? [
          'https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png',
          'https://b.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png',
        ]
      : [
          'https://a.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}@2x.png',
          'https://b.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}@2x.png',
        ];
  return {
    version: 8,
    sources: {
      'carto-raster': {
        type: 'raster',
        tiles,
        tileSize: 256,
        attribution: '&copy; CARTO &copy; OpenStreetMap',
      },
    },
    layers: [{ id: 'carto-raster-layer', type: 'raster', source: 'carto-raster' }],
  };
}

function buildHeatmapGeoJson(stations: StationHealthSummary[]) {
  const maxEnergy = Math.max(1, ...stations.map((s) => s.periodEnergyKwh));
  return {
    type: 'FeatureCollection' as const,
    features: stations.map((s) => {
      const energyRatio = s.periodEnergyKwh / maxEnergy;
      const weight = +(
        0.15 +
        energyRatio * 0.65 +
        (s.urgencyScore / 100) * 0.25
      ).toFixed(3);
      return {
        type: 'Feature' as const,
        properties: { weight },
        geometry: {
          type: 'Point' as const,
          coordinates: [s.station.lng, s.station.lat] as [number, number],
        },
      };
    }),
  };
}

export function DhakaTwin3DMap({
  allStations,
  selectedArea,
  selectedStationId,
  theme,
  isFullscreen,
  onToggleFullscreen,
  onExitFullscreen,
  onFocusStation,
  onInspectStation,
}: DhakaTwin3DMapProps) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const hudRef = useRef<HTMLElement | null>(null);
  const camBadgeRef = useRef<HTMLDivElement | null>(null);
  const tileStatusRef = useRef<HTMLDivElement | null>(null);

  const mapRef = useRef<MapLibreMap | null>(null);
  const hitBoxesRef = useRef<PrismHitBox[]>([]);
  const sizeRef = useRef({ cw: 800, ch: 440 });
  const activeStyleThemeRef = useRef<'dark' | 'light'>(theme);
  const styleLoadedRef = useRef(false);
  const usingRasterFallbackRef = useRef(false);
  const prevAreaRef = useRef<string>(selectedArea);
  const prevStationRef = useRef<string | null>(null);

  const [is3D, setIs3D] = useState(true);
  const [autoOrbit, setAutoOrbit] = useState(false);
  const [showHeat, setShowHeat] = useState(false);
  const [showArcs, setShowArcs] = useState(true);
  const [showBuildings, setShowBuildings] = useState(true);
  const [towerScale, setTowerScale] = useState<1.0 | 1.3>(1.0);
  const [statusFilter, setStatusFilter] = useState<StationHealthStatus | null>(null);
  const [hoveredStationId, setHoveredStationId] = useState<string | null>(null);

  const stateRef = useRef({
    allStations,
    selectedArea,
    selectedStationId,
    hoveredStationId,
    statusFilter,
    theme,
    is3D,
    autoOrbit,
    showHeat,
    showArcs,
    showBuildings,
    towerScale,
    onFocusStation,
    onInspectStation,
  });

  useEffect(() => {
    stateRef.current = {
      allStations,
      selectedArea,
      selectedStationId,
      hoveredStationId,
      statusFilter,
      theme,
      is3D,
      autoOrbit,
      showHeat,
      showArcs,
      showBuildings,
      towerScale,
      onFocusStation,
      onInspectStation,
    };
  }, [
    allStations,
    selectedArea,
    selectedStationId,
    hoveredStationId,
    statusFilter,
    theme,
    is3D,
    autoOrbit,
    showHeat,
    showArcs,
    showBuildings,
    towerScale,
    onFocusStation,
    onInspectStation,
  ]);

  // Attaches subdued 3D buildings (fail-safe) + real WebGL EV demand heatmap after style load
  const attachCustomLayers = useCallback((map: MapLibreMap) => {
    const style = map.getStyle();
    if (!style || !style.layers) return;

    let firstLabelLayerId: string | undefined;
    for (const layer of style.layers) {
      if (layer.type === 'symbol' && layer.layout && 'text-field' in layer.layout) {
        firstLabelLayerId = layer.id;
        break;
      }
    }

    const st = stateRef.current;

    // 1. Subdued 3D extruded Dhaka buildings via OpenFreeMap planet vector source (fail-safe)
    try {
      if (!map.getSource('ofm-buildings')) {
        map.addSource('ofm-buildings', {
          type: 'vector',
          url: 'https://tiles.openfreemap.org/planet',
        });
      }
      if (!map.getLayer('3d-buildings')) {
        map.addLayer(
          {
            id: '3d-buildings',
            source: 'ofm-buildings',
            'source-layer': 'building',
            type: 'fill-extrusion',
            minzoom: 12.8,
            filter: ['!=', ['get', 'hide_3d'], true],
            layout: { visibility: st.showBuildings ? 'visible' : 'none' },
            paint: {
              'fill-extrusion-color': st.theme === 'dark' ? '#1E2D40' : '#CBD5E1',
              'fill-extrusion-height': [
                'interpolate',
                ['linear'],
                ['zoom'],
                12.8,
                0,
                13.6,
                ['coalesce', ['get', 'render_height'], 14],
              ],
              'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0],
              'fill-extrusion-opacity': st.theme === 'dark' ? 0.56 : 0.44,
            },
          },
          firstLabelLayerId
        );
      }
    } catch {
      // Basemap stays crisp even if optional 3D building tiles are unreachable
    }

    // 2. Real WebGL EV demand heatmap weighted by station energy & urgency
    if (!map.getSource('ev-stations-heat')) {
      map.addSource('ev-stations-heat', {
        type: 'geojson',
        data: buildHeatmapGeoJson(st.allStations),
      });
    }

    if (!map.getLayer('ev-demand-heat')) {
      map.addLayer(
        {
          id: 'ev-demand-heat',
          type: 'heatmap',
          source: 'ev-stations-heat',
          layout: { visibility: st.showHeat ? 'visible' : 'none' },
          paint: {
            'heatmap-weight': ['get', 'weight'],
            'heatmap-intensity': ['interpolate', ['linear'], ['zoom'], 10, 0.9, 15, 2.1],
            'heatmap-radius': ['interpolate', ['linear'], ['zoom'], 10, 28, 14, 48],
            'heatmap-opacity': 0.72,
            'heatmap-color': [
              'interpolate',
              ['linear'],
              ['heatmap-density'],
              0,
              'rgba(16, 185, 129, 0)',
              0.28,
              'rgba(16, 185, 129, 0.48)',
              0.58,
              'rgba(34, 211, 238, 0.65)',
              0.82,
              'rgba(245, 158, 11, 0.78)',
              1,
              'rgba(239, 68, 68, 0.92)',
            ],
          },
        },
        firstLabelLayerId
      );
    }
  }, []);

  // Initialize MapLibre GL JS + CARTO Vector/Raster Fallback + High-DPI Prism Canvas
  useEffect(() => {
    const viewport = viewportRef.current;
    const mapContainer = mapContainerRef.current;
    const canvas = canvasRef.current;
    if (!viewport || !mapContainer || !canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resizeAll = () => {
      const rect = viewport.getBoundingClientRect();
      const cw = Math.max(280, rect.width);
      const ch = Math.max(240, rect.height);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(cw * dpr);
      canvas.height = Math.round(ch * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      sizeRef.current = { cw, ch };
      mapRef.current?.resize();
    };

    resizeAll();
    const ro = new ResizeObserver(resizeAll);
    ro.observe(viewport);

    let map: MapLibreMap | null = null;
    let rafId = 0;
    let fallbackTimer: ReturnType<typeof setTimeout> | null = null;
    styleLoadedRef.current = false;

    const renderFrame = (time: number, mapInstance: MapLibreMap) => {
      const st = stateRef.current;
      const { cw, ch } = sizeRef.current;

      let hudBox: HudExclusionBox | null = null;
      if (hudRef.current) {
        const cardRect = viewport.getBoundingClientRect();
        const hudRect = hudRef.current.getBoundingClientRect();
        const cardLeft = hudRect.left - cardRect.left;
        const cardTop = hudRect.top - cardRect.top;
        const cardRight = hudRect.right - cardRect.left;
        const cardBottom = hudRect.bottom - cardRect.top;
        hudBox = {
          x: cardLeft - 10,
          y: cardTop - 10,
          w: hudRect.width + 20,
          h: hudRect.height + 20,
          cardLeft,
          cardTop,
          cardRight,
          cardBottom,
        };
      }

      hitBoxesRef.current = renderPrismOverlay({
        ctx,
        map: mapInstance,
        cw,
        ch,
        time,
        stations: st.allStations,
        selectedArea: st.selectedArea,
        statusFilter: st.statusFilter,
        selectedId: st.selectedStationId,
        hoveredId: st.hoveredStationId,
        theme: st.theme,
        towerScale: st.towerScale,
        showArcs: st.showArcs,
        hudBox,
      });
    };

    const updateCamTelemetry = (mapInstance: MapLibreMap) => {
      if (!camBadgeRef.current) return;
      const p = Math.round(mapInstance.getPitch());
      const b = Math.round(mapInstance.getBearing());
      const z = mapInstance.getZoom().toFixed(2);
      camBadgeRef.current.textContent = `PITCH ${p}° · BEARING ${b}° · Z${z}`;
    };

    try {
      const initialTheme = stateRef.current.theme;
      activeStyleThemeRef.current = initialTheme;
      usingRasterFallbackRef.current = false;
      setWorkerUrl(MAPLIBRE_WORKER_URL);

      const mapInstance = new MapLibreMap({
        container: mapContainer,
        style: CARTO_VECTOR_STYLES[initialTheme],
        center: INITIAL_VIEW.center,
        zoom: INITIAL_VIEW.zoom,
        pitch: INITIAL_VIEW.pitch,
        bearing: INITIAL_VIEW.bearing,
        maxPitch: 72,
      });
      map = mapInstance;
      mapRef.current = mapInstance;

      const triggerRasterFallback = () => {
        if (usingRasterFallbackRef.current) return;
        usingRasterFallbackRef.current = true;
        mapInstance.setStyle(buildRasterFallbackStyle(stateRef.current.theme));
      };

      fallbackTimer = setTimeout(() => {
        if (!styleLoadedRef.current) triggerRasterFallback();
      }, 4200);

      mapInstance.on('error', () => {
        if (!styleLoadedRef.current) triggerRasterFallback();
      });

      mapInstance.on('style.load', () => {
        styleLoadedRef.current = true;
        if (fallbackTimer) clearTimeout(fallbackTimer);
        attachCustomLayers(mapInstance);
        if (tileStatusRef.current) tileStatusRef.current.style.display = 'none';
      });

      mapInstance.on('load', () => {
        styleLoadedRef.current = true;
        if (fallbackTimer) clearTimeout(fallbackTimer);
        if (tileStatusRef.current) tileStatusRef.current.style.display = 'none';
      });

      mapInstance.on('render', () => renderFrame(performance.now(), mapInstance));
      mapInstance.on('move', () => updateCamTelemetry(mapInstance));
      mapInstance.on('dragstart', () => {
        if (stateRef.current.autoOrbit) setAutoOrbit(false);
      });

      mapInstance.on('mousemove', (e) => {
        const { x, y } = e.point;
        let found: string | null = null;
        for (let i = hitBoxesRef.current.length - 1; i >= 0; i--) {
          const b = hitBoxesRef.current[i];
          if (x >= b.minX && x <= b.maxX && y >= b.minY && y <= b.maxY) {
            found = b.id;
            break;
          }
        }
        if (found !== stateRef.current.hoveredStationId) {
          setHoveredStationId(found);
          mapInstance.getCanvas().style.cursor = found ? 'pointer' : '';
        }
      });

      mapInstance.on('click', (e) => {
        const { x, y } = e.point;
        for (let i = hitBoxesRef.current.length - 1; i >= 0; i--) {
          const b = hitBoxesRef.current[i];
          if (x >= b.minX && x <= b.maxX && y >= b.minY && y <= b.maxY) {
            stateRef.current.onFocusStation(b.id);
            stateRef.current.onInspectStation(b.id);
            return;
          }
        }
      });

      updateCamTelemetry(mapInstance);

      const tick = (now: number) => {
        if (stateRef.current.autoOrbit) {
          mapInstance.setBearing((mapInstance.getBearing() + 0.14) % 360);
        }
        renderFrame(now, mapInstance);
        rafId = requestAnimationFrame(tick);
      };
      rafId = requestAnimationFrame(tick);
    } catch {
      if (tileStatusRef.current) {
        tileStatusRef.current.textContent = 'WebGL unavailable — enable hardware acceleration.';
        tileStatusRef.current.style.display = 'block';
      }
    }

    return () => {
      if (fallbackTimer) clearTimeout(fallbackTimer);
      cancelAnimationFrame(rafId);
      ro.disconnect();
      if (map) map.remove();
      mapRef.current = null;
    };
  }, [attachCustomLayers]);

  // Keyboard shortcuts: F to toggle Fullscreen, Escape to exit Fullscreen
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'SELECT' ||
          target.tagName === 'TEXTAREA');
      if (inInput) return;

      if (e.key === 'Escape' && isFullscreen && !document.querySelector('[role="dialog"]')) {
        onExitFullscreen();
      } else if ((e.key === 'f' || e.key === 'F') && !e.ctrlKey && !e.metaKey && !e.altKey) {
        onToggleFullscreen();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFullscreen, onExitFullscreen, onToggleFullscreen]);

  // Lock page scroll and resize MapLibre when Fullscreen toggles
  useEffect(() => {
    if (!isFullscreen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const raf = requestAnimationFrame(() => mapRef.current?.resize());
    return () => {
      cancelAnimationFrame(raf);
      document.body.style.overflow = prevOverflow;
      requestAnimationFrame(() => mapRef.current?.resize());
    };
  }, [isFullscreen]);

  // Switch CARTO vector or raster fallback style when global theme changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map || activeStyleThemeRef.current === theme) return;
    activeStyleThemeRef.current = theme;
    styleLoadedRef.current = false;
    map.setStyle(
      usingRasterFallbackRef.current
        ? buildRasterFallbackStyle(theme)
        : CARTO_VECTOR_STYLES[theme]
    );
  }, [theme]);

  // Keep WebGL heatmap synced with real station energy & urgency
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const source = map.getSource('ev-stations-heat') as GeoJSONSource | undefined;
    if (source) source.setData(buildHeatmapGeoJson(allStations));
  }, [allStations]);

  // Fly camera to area centroid when global Area filter changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map || prevAreaRef.current === selectedArea) return;
    prevAreaRef.current = selectedArea;

    if (selectedArea === 'ALL') {
      map.flyTo({
        ...INITIAL_VIEW,
        pitch: stateRef.current.is3D ? 56 : 0,
        duration: 1100,
      });
      return;
    }

    const areaStations = allStations.filter((s) => s.station.area === selectedArea);
    if (areaStations.length > 0) {
      const avgLng =
        areaStations.reduce((sum, s) => sum + s.station.lng, 0) / areaStations.length;
      const avgLat =
        areaStations.reduce((sum, s) => sum + s.station.lat, 0) / areaStations.length;
      map.flyTo({
        center: [avgLng, avgLat],
        zoom: 14.0,
        pitch: stateRef.current.is3D ? 58 : 0,
        duration: 1100,
      });
    }
  }, [selectedArea, allStations]);

  // Fly camera when station selection changes after initial mount
  useEffect(() => {
    if (!selectedStationId) return;
    if (prevStationRef.current === null) {
      prevStationRef.current = selectedStationId;
      return;
    }
    if (prevStationRef.current === selectedStationId) return;
    prevStationRef.current = selectedStationId;

    const map = mapRef.current;
    const target = allStations.find((s) => s.station.station_id === selectedStationId);
    if (map && target) {
      map.flyTo({
        center: [target.station.lng, target.station.lat],
        zoom: Math.max(map.getZoom(), 13.6),
        pitch: stateRef.current.is3D ? 58 : 0,
        duration: 1050,
        essential: true,
      });
    }
  }, [selectedStationId, allStations]);

  useEffect(() => {
    const map = mapRef.current;
    if (map?.getLayer('ev-demand-heat')) {
      map.setLayoutProperty('ev-demand-heat', 'visibility', showHeat ? 'visible' : 'none');
    }
  }, [showHeat]);

  useEffect(() => {
    const map = mapRef.current;
    if (map?.getLayer('3d-buildings')) {
      map.setLayoutProperty('3d-buildings', 'visibility', showBuildings ? 'visible' : 'none');
    }
  }, [showBuildings]);

  const activeFocusId = hoveredStationId ?? selectedStationId;
  const focusedStation = useMemo(
    () =>
      allStations.find((s) => s.station.station_id === activeFocusId) ??
      allStations[0] ??
      null,
    [allStations, activeFocusId]
  );

  const healthyCount = allStations.filter((s) => s.status === 'healthy').length;
  const warningCount = allStations.filter((s) => s.status === 'warning').length;
  const criticalCount = allStations.filter((s) => s.status === 'critical').length;

  const toggleTilt = () => {
    const next = !is3D;
    setIs3D(next);
    mapRef.current?.easeTo({
      pitch: next ? INITIAL_VIEW.pitch : 0,
      bearing: next ? INITIAL_VIEW.bearing : 0,
      duration: 750,
    });
  };

  const handleReset = () => {
    setAutoOrbit(false);
    setStatusFilter(null);
    setIs3D(true);
    mapRef.current?.flyTo({
      ...INITIAL_VIEW,
      duration: 1100,
    });
  };

  const handleFlyStreet = () => {
    if (!focusedStation || !mapRef.current) return;
    setIs3D(true);
    mapRef.current.flyTo({
      center: [focusedStation.station.lng, focusedStation.station.lat],
      zoom: 15.4,
      pitch: 64,
      bearing: -22,
      duration: 1200,
    });
  };

  const hudUrgencyColor =
    focusedStation?.status === 'critical'
      ? 'var(--accent-red)'
      : focusedStation?.status === 'warning'
        ? 'var(--accent-amber)'
        : 'var(--accent-emerald-bright)';

  const hudBadgeBg =
    focusedStation?.status === 'critical'
      ? 'var(--accent-red-soft)'
      : focusedStation?.status === 'warning'
        ? 'var(--accent-amber-soft)'
        : 'var(--accent-emerald-soft)';

  return (
    <div
      className={
        isFullscreen
          ? 'fixed inset-0 z-50 flex flex-col overflow-hidden'
          : 'gp-panel flex flex-col xl:flex-[64] xl:min-h-0 overflow-hidden'
      }
      style={isFullscreen ? { background: 'var(--bg-canvas)' } : undefined}
    >
      {/* Compact 36px Header Bar */}
      <div className="gp-panel-header overflow-x-auto">
        <div className="flex items-center gap-2 shrink-0">
          <h2
            className="text-[11px] font-semibold uppercase tracking-wider whitespace-nowrap"
            style={{ color: 'var(--text-primary)' }}
          >
            Dhaka 3D Digital Twin
          </h2>
          <span
            className="text-[10px] font-mono-num px-1.5 py-0.5 rounded whitespace-nowrap"
            style={{ background: 'var(--bg-input)', color: 'var(--text-secondary)' }}
          >
            {allStations.length} stations
          </span>
        </div>

        <div className="flex items-center gap-1 text-[10.5px] font-semibold shrink-0">
          <button
            type="button"
            onClick={toggleTilt}
            className="h-6 px-2 rounded cursor-pointer transition whitespace-nowrap"
            style={{
              background: is3D ? 'var(--accent-emerald-soft)' : 'var(--bg-input)',
              color: is3D ? 'var(--accent-emerald-bright)' : 'var(--text-secondary)',
            }}
          >
            {is3D ? '3D Tilt' : '2D'}
          </button>

          <button
            type="button"
            onClick={() => setAutoOrbit((v) => !v)}
            className="h-6 px-2 rounded cursor-pointer transition whitespace-nowrap hidden sm:inline-flex items-center"
            style={{
              background: autoOrbit ? 'var(--accent-cyan-soft)' : 'var(--bg-input)',
              color: autoOrbit ? 'var(--accent-cyan-bright)' : 'var(--text-secondary)',
            }}
          >
            Orbit
          </button>

          <button
            type="button"
            onClick={() => setShowHeat((v) => !v)}
            className="h-6 px-2 rounded cursor-pointer transition whitespace-nowrap"
            style={{
              background: showHeat ? 'var(--accent-amber-soft)' : 'var(--bg-input)',
              color: showHeat ? 'var(--accent-amber)' : 'var(--text-secondary)',
            }}
          >
            Heat
          </button>

          <button
            type="button"
            onClick={() => setShowArcs((v) => !v)}
            className="h-6 px-2 rounded cursor-pointer transition whitespace-nowrap hidden md:inline-flex items-center"
            style={{
              background: showArcs ? 'var(--accent-cyan-soft)' : 'var(--bg-input)',
              color: showArcs ? 'var(--accent-cyan-bright)' : 'var(--text-secondary)',
            }}
          >
            Arcs
          </button>

          <button
            type="button"
            onClick={() => setTowerScale((s) => (s === 1.0 ? 1.3 : 1.0))}
            className="h-6 px-2 rounded cursor-pointer transition whitespace-nowrap hidden md:inline-flex items-center"
            style={{
              background: 'var(--accent-cyan-soft)',
              color: 'var(--accent-cyan-bright)',
            }}
          >
            {towerScale === 1.0 ? 'Towers: Bold' : 'Towers: XL'}
          </button>

          <button
            type="button"
            onClick={() => setShowBuildings((v) => !v)}
            className="h-6 px-2 rounded cursor-pointer transition whitespace-nowrap hidden md:inline-flex items-center"
            style={{
              background: showBuildings ? 'var(--accent-cyan-soft)' : 'var(--bg-input)',
              color: showBuildings ? 'var(--accent-cyan-bright)' : 'var(--text-secondary)',
            }}
          >
            Buildings
          </button>

          <div
            className="flex items-center h-6 rounded overflow-hidden"
            style={{
              border: '1px solid var(--border-subtle)',
              background: 'var(--bg-input)',
            }}
          >
            <button
              type="button"
              onClick={() => mapRef.current?.zoomIn({ duration: 350 })}
              className="px-1.5 h-full hover:opacity-80 cursor-pointer"
              title="Zoom In"
              aria-label="Zoom In"
            >
              <Plus className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => mapRef.current?.zoomOut({ duration: 350 })}
              className="px-1.5 h-full hover:opacity-80 cursor-pointer border-x"
              style={{ borderColor: 'var(--border-subtle)' }}
              title="Zoom Out"
              aria-label="Zoom Out"
            >
              <Minus className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="px-1.5 h-full hover:opacity-80 cursor-pointer"
              title="Reset Dhaka Overview"
              aria-label="Reset Dhaka Overview"
            >
              <RotateCcw className="w-3 h-3" />
            </button>
          </div>

          <button
            type="button"
            onClick={onToggleFullscreen}
            className="h-6 px-2 rounded cursor-pointer transition inline-flex items-center gap-1 whitespace-nowrap"
            style={{
              background: isFullscreen ? 'var(--accent-emerald-soft)' : 'var(--bg-input)',
              color: isFullscreen ? 'var(--accent-emerald-bright)' : 'var(--text-primary)',
              border: '1px solid var(--border-subtle)',
            }}
            title={isFullscreen ? 'Exit Fullscreen (Esc / F)' : 'Fullscreen Map (F)'}
          >
            {isFullscreen ? (
              <>
                <Minimize2 className="w-3 h-3" />
                <span>Exit</span>
              </>
            ) : (
              <>
                <Maximize2 className="w-3 h-3" />
                <span className="hidden sm:inline">Full</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* WebGL Map + High-DPI Crystal Prism Canvas Container */}
      <div
        ref={viewportRef}
        className={`twin-viewport ${
          isFullscreen
            ? 'flex-1 min-h-0'
            : 'h-[410px] lg:h-[440px] xl:h-auto xl:flex-1 xl:min-h-0'
        }`}
      >
        <div ref={mapContainerRef} className="twin-map-layer" />
        <div className="map-vignette" />
        <div className="map-horizon-fog" />
        <canvas
          ref={canvasRef}
          className="absolute inset-0 w-full h-full pointer-events-none z-10"
        />

        <div
          ref={tileStatusRef}
          className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-20 px-3 py-2 rounded-lg text-[11px] font-semibold pointer-events-none"
          style={{
            background: 'var(--bg-panel)',
            border: '1px solid var(--border-subtle)',
            color: 'var(--text-primary)',
          }}
        >
          Loading Dhaka 3D map tiles…
        </div>

        {/* Floating Selected Station HUD Card */}
        {focusedStation && (
          <aside ref={hudRef} className="floating-hud top-2.5 right-2.5 w-[244px] sm:w-[266px] p-3 text-[11px]">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div
                  className="font-mono-num text-[10px] font-bold truncate"
                  style={{ color: 'var(--accent-cyan-bright)' }}
                >
                  {focusedStation.station.station_id} • {focusedStation.station.area}
                </div>
                <div
                  className="text-[13px] font-extrabold mt-0.5 leading-tight truncate"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {focusedStation.station.name}
                </div>
              </div>
              <span
                className="text-[9px] font-mono-num font-bold uppercase px-1.5 py-0.5 rounded-full shrink-0"
                style={{ background: hudBadgeBg, color: hudUrgencyColor }}
              >
                {focusedStation.status}
              </span>
            </div>

            <div className="mt-2">
              <div className="flex justify-between text-[10px]">
                <span style={{ color: 'var(--text-secondary)' }}>Urgency Score</span>
                <strong className="font-mono-num" style={{ color: hudUrgencyColor }}>
                  {focusedStation.urgencyScore}/100
                </strong>
              </div>
              <div
                className="w-full h-1 rounded-full overflow-hidden mt-1"
                style={{ background: 'var(--bg-input)' }}
              >
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${focusedStation.urgencyScore}%`,
                    background: hudUrgencyColor,
                  }}
                />
              </div>
            </div>

            <div
              className="mt-2 space-y-0.5 text-[10.5px]"
              style={{ color: 'var(--text-secondary)' }}
            >
              <div className="font-medium truncate" style={{ color: 'var(--text-primary)' }}>
                {focusedStation.faultSummary}
              </div>
              <div className="font-mono-num text-[9.5px] truncate">
                ৳{focusedStation.station.price_per_kwh_bdt}/kWh •{' '}
                {focusedStation.station.lat.toFixed(4)}°N, {focusedStation.station.lng.toFixed(4)}°E
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1.5 mt-2.5">
              <button
                type="button"
                onClick={handleFlyStreet}
                className="py-1 px-2 rounded-lg text-[10.5px] font-semibold border cursor-pointer transition hover:opacity-90"
                style={{
                  background: 'var(--bg-input)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--text-primary)',
                }}
              >
                Street View
              </button>
              <button
                type="button"
                onClick={() => onInspectStation(focusedStation.station.station_id)}
                className="py-1 px-2 rounded-lg text-[10.5px] font-semibold text-white cursor-pointer transition hover:opacity-90"
                style={{
                  background: 'linear-gradient(90deg, #059669, #10B981)',
                }}
              >
                Inspect Bays →
              </button>
            </div>
          </aside>
        )}

        {/* Bottom-Left Interactive Legend */}
        <div
          className="absolute left-3 bottom-3 z-20 rounded-lg px-1.5 py-1 flex items-center gap-1 flex-wrap"
          style={{
            background: 'var(--bg-panel)',
            border: '1px solid var(--border-subtle)',
          }}
        >
          {(
            [
              { id: 'healthy', label: 'Healthy', count: healthyCount, color: '#10B981' },
              { id: 'warning', label: 'Warning', count: warningCount, color: '#F59E0B' },
              { id: 'critical', label: 'Critical', count: criticalCount, color: '#EF4444' },
            ] as const
          ).map((item) => {
            const active = statusFilter === item.id;
            const dimmed = statusFilter !== null && !active;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() =>
                  setStatusFilter((prev) => (prev === item.id ? null : item.id))
                }
                className="px-1.5 py-0.5 rounded text-[10.5px] font-semibold inline-flex items-center gap-1 cursor-pointer transition"
                style={{
                  background: active ? 'var(--bg-input)' : 'transparent',
                  border: active ? '1px solid var(--border-strong)' : '1px solid transparent',
                  color: 'var(--text-primary)',
                  opacity: dimmed ? 0.42 : 1,
                }}
              >
                <span
                  className="w-2 h-2 rounded-full"
                  style={{ background: item.color }}
                />
                <span>{item.label}</span>
                <span className="font-mono-num" style={{ color: 'var(--text-muted)' }}>
                  {item.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Bottom-Right Camera Telemetry Pill */}
        <div
          ref={camBadgeRef}
          className="hidden sm:block absolute right-3 bottom-7 z-20 rounded px-2 py-0.5 text-[10px] font-mono-num font-semibold pointer-events-none"
          style={{
            background: 'var(--bg-panel)',
            border: '1px solid var(--border-subtle)',
            color: 'var(--text-secondary)',
          }}
        >
          PITCH 54° · BEARING -12° · Z11.30
        </div>
      </div>
    </div>
  );
}
