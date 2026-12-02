"use client";

import Link from "next/link";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";

import * as maplibregl from "maplibre-gl";

import type {
  GeoJSONSource,
  Map as MapLibreMap,
  Marker as MapLibreMarker,
} from "maplibre-gl";

import type {
  FeatureCollection,
  Point,
  LineString,
} from "geojson";

// MapLibre GL JS v6 - Next.js Worker Configuration
maplibregl.setWorkerUrl(
  new URL(
    "maplibre-gl/dist/maplibre-gl-worker.mjs",
    import.meta.url
  ).toString()
);

import {
  Activity,
  ArrowLeft,
  Cloud,
  CloudRain,
  CloudSun,
  Compass,
  Crosshair,
  Droplets,
  Gauge,
  Layers3,
  LocateFixed,
  LoaderCircle,
  MapPin,
  Pause,
  Play,
  RefreshCw,
  Search,
  Thermometer,
  Wind,
  X,
} from "lucide-react";

import "maplibre-gl/dist/maplibre-gl.css";
import "./radar.css";

type LayerKey =
  | "radar"
  | "wind"
  | "temperature"
  | "clouds"
  | "pressure";

type WeatherPoint = {
  temperature: number | null;
  precipitation: number | null;
  cloudCover: number | null;
  pressure: number | null;
  windSpeed: number | null;
  windDirection: number | null;
};

type WeatherGrid = FeatureCollection<Point, WeatherPoint> & {
  meta?: {
    west: number;
    south: number;
    east: number;
    north: number;
    zoom: number;
    columns: number;
    rows: number;
    pointCount: number;
    resolution: string;
  };
  generatedAt?: string | null;
  updatedAt?: string;
  source?: string;
};

type PressureContourProperties = {
  level: number;
  label: string;
};

type PressureContourCollection = FeatureCollection<
  LineString,
  PressureContourProperties
>;

type RainFrame = {
  time: number;
  path: string;
};

type RainResponse = {
  host: string;
  generated: number;
  radar?: {
    past?: RainFrame[];
    nowcast?: RainFrame[];
  };
};

type LocationResult = {
  id: number;
  name: string;
  latitude: number;
  longitude: number;
  country: string;
  admin1?: string;
  country_code?: string;
};

type WindNode = {
  lat: number;
  lng: number;
  speed: number;
  direction: number;
};

type Particle = {
  id: number;
  lat: number;
  lng: number;
  dx: number;
  dy: number;
};

const EMPTY_GRID: WeatherGrid = {
  type: "FeatureCollection",
  features: [],
};

const EMPTY_PRESSURE_CONTOURS: PressureContourCollection = {
  type: "FeatureCollection",
  features: [],
};

const LAYERS: {
  id: LayerKey;
  label: string;
  description: string;
  icon: typeof Cloud;
}[] = [
  {
    id: "radar",
    label: "Radar hujan",
    description: "Pantulan radar presipitasi",
    icon: CloudRain,
  },
  {
    id: "wind",
    label: "Angin",
    description: "Arah, kecepatan, dan aliran angin",
    icon: Wind,
  },
  {
    id: "temperature",
    label: "Temperatur",
    description: "Suhu udara 2 meter pada area peta",
    icon: Thermometer,
  },
  {
    id: "clouds",
    label: "Awan",
    description: "Persentase tutupan awan",
    icon: Cloud,
  },
  {
    id: "pressure",
    label: "Tekanan",
    description: "Tekanan udara dan garis isobar",
    icon: Gauge,
  },
];

const HEAT_CONFIG = {
  temperature: {
    property: "temperature",
    min: -35,
    max: 45,
    unit: "°C",
    left: "-35°C",
    middle: "5°C",
    right: "45°C",
    title: "Suhu udara",
    colors: [
      "interpolate", ["linear"], ["get", "temperature"],
      -35, "#8EC7E8",
      0, "#B9E4DE",
      15, "#F4DCA9",
      30, "#EEB0B6",
      45, "#C96FA0",
    ],
  },
  clouds: {
    property: "cloudCover",
    min: 0,
    max: 100,
    unit: "%",
    left: "0%",
    middle: "50%",
    right: "100%",
    title: "Tutupan awan",
    colors: [
      "interpolate", ["linear"], ["get", "cloudCover"],
      0, "rgba(234,240,248,0.08)",
      25, "#EAF0F8",
      50, "#C7D7EE",
      75, "#9E83BD",
      100, "#755A9A",
    ],
  },
  pressure: {
    property: "pressure",
    min: 960,
    max: 1040,
    unit: "hPa",
    left: "960 hPa",
    middle: "1000 hPa",
    right: "1040 hPa",
    title: "Tekanan udara",
    colors: [
      "interpolate", ["linear"], ["get", "pressure"],
      960, "#8CB7E2",
      980, "#A4DCD7",
      1000, "#E3D5EC",
      1020, "#EAB4D0",
      1040, "#D986A7",
    ],
  },
} as const;

function formatTime(timestamp: number) {
  return new Date(timestamp * 1000).toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Jakarta",
  });
}

function formatDateTime(timestamp: number) {
  return new Date(timestamp * 1000).toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Asia/Jakarta",
  });
}

function formatCoordinate(
  value: number,
  positive: string,
  negative: string
) {
  return `${Math.abs(value).toFixed(3)}° ${value >= 0 ? positive : negative}`;
}

function buildPressureContours(grid: WeatherGrid | null): PressureContourCollection {
  const meta = grid?.meta;
  if (!grid || !meta) return EMPTY_PRESSURE_CONTOURS;

  const { rows, columns } = meta;
  if (
    !Number.isInteger(rows) ||
    !Number.isInteger(columns) ||
    rows < 2 ||
    columns < 2 ||
    grid.features.length < rows * columns
  ) {
    return EMPTY_PRESSURE_CONTOURS;
  }

  const values = grid.features
    .map((feature) => feature.properties.pressure)
    .filter((value): value is number =>
      typeof value === "number" && Number.isFinite(value)
    );

  if (values.length < 4) return EMPTY_PRESSURE_CONTOURS;

  const minimum = Math.min(...values);
  const maximum = Math.max(...values);
  const interval = maximum - minimum < 8 ? 2 : 4;
  const firstLevel = Math.ceil(minimum / interval) * interval;
  const features: PressureContourCollection["features"] = [];

  const interpolateEdge = (
    a: [number, number],
    b: [number, number],
    valueA: number,
    valueB: number,
    level: number
  ): [number, number] => {
    const ratio = Math.max(
      0,
      Math.min(1, (level - valueA) / (valueB - valueA))
    );
    return [
      a[0] + (b[0] - a[0]) * ratio,
      a[1] + (b[1] - a[1]) * ratio,
    ];
  };

  for (
    let level = firstLevel;
    level <= maximum && features.length < 9000;
    level += interval
  ) {
    for (let row = 0; row < rows - 1; row += 1) {
      for (let column = 0; column < columns - 1; column += 1) {
        const southwest = grid.features[row * columns + column];
        const southeast = grid.features[row * columns + column + 1];
        const northeast = grid.features[(row + 1) * columns + column + 1];
        const northwest = grid.features[(row + 1) * columns + column];

        const corners = [southwest, southeast, northeast, northwest];
        const cornerValues = corners.map((corner) => corner.properties.pressure);

        if (
          cornerValues.some(
            (value) => typeof value !== "number" || !Number.isFinite(value)
          )
        ) {
          continue;
        }

        const coordinates = corners.map(
          (corner) => corner.geometry.coordinates as [number, number]
        );
        const crossings: [number, number][] = [];
        const edges: [number, number][] = [
          [0, 1],
          [1, 2],
          [2, 3],
          [3, 0],
        ];

        for (const [aIndex, bIndex] of edges) {
          const valueA = cornerValues[aIndex] as number;
          const valueB = cornerValues[bIndex] as number;
          const crosses =
            (valueA < level && valueB >= level) ||
            (valueA >= level && valueB < level);

          if (!crosses || valueA === valueB) continue;

          crossings.push(
            interpolateEdge(
              coordinates[aIndex],
              coordinates[bIndex],
              valueA,
              valueB,
              level
            )
          );
        }

        const addSegment = (
          first: [number, number],
          second: [number, number]
        ) => {
          // Avoid drawing long false segments across the antimeridian.
          if (Math.abs(first[0] - second[0]) > 180) return;

          features.push({
            type: "Feature",
            properties: {
              level,
              label: `${level} hPa`,
            },
            geometry: {
              type: "LineString",
              coordinates: [first, second],
            },
          });
        };

        if (crossings.length === 2) {
          addSegment(crossings[0], crossings[1]);
        } else if (crossings.length === 4) {
          addSegment(crossings[0], crossings[1]);
          addSegment(crossings[2], crossings[3]);
        }
      }
    }
  }

  return {
    type: "FeatureCollection",
    features,
  };
}

export default function WeatherRadarPage() {
  const mapContainerRef = useRef<HTMLDivElement>(null);

  const mapRef = useRef<MapLibreMap | null>(null);

  const markerRef = useRef<MapLibreMarker | null>(null);

  const windAnimationRef = useRef<number | null>(null);
  const gridRequestIdRef = useRef(0);
  const gridAbortRef = useRef<AbortController | null>(null);

  const [isMapReady, setIsMapReady] = useState(false);

  const [activeLayer, setActiveLayer] =
    useState<LayerKey>("radar");

  const [weatherGrid, setWeatherGrid] =
    useState<WeatherGrid | null>(null);

  const [weatherStatus, setWeatherStatus] = useState<
    "loading" | "ready" | "error"
  >("loading");

  const [radarStatus, setRadarStatus] = useState<
    "loading" | "ready" | "error"
  >("loading");

  const [rainHost, setRainHost] = useState("");

  const [rainFrames, setRainFrames] = useState<RainFrame[]>([]);

  const [activeFrame, setActiveFrame] = useState(0);

  const [isPlaying, setIsPlaying] = useState(false);

  const [searchValue, setSearchValue] = useState("");

  const [searchResults, setSearchResults] = useState<
    LocationResult[]
  >([]);

  const [isSearching, setIsSearching] = useState(false);

  const [selectedLocation, setSelectedLocation] =
    useState("Indonesia");

  const [selectedCoordinates, setSelectedCoordinates] = useState({
    lat: -2,
    lng: 118,
  });

  const [message, setMessage] = useState("");

  const [isLocating, setIsLocating] = useState(false);

  const [isRefreshing, setIsRefreshing] = useState(false);

  const currentFrame = rainFrames[activeFrame] ?? null;

  const selectedLayerInfo = LAYERS.find(
    (layer) => layer.id === activeLayer
  );

  const selectedHeatConfig = useMemo(() => {
    if (
      activeLayer === "temperature" ||
      activeLayer === "clouds" ||
      activeLayer === "pressure"
    ) {
      return HEAT_CONFIG[activeLayer];
    }

    return null;
  }, [activeLayer]);

  const pressureContours = useMemo(
    () => buildPressureContours(weatherGrid),
    [weatherGrid]
  );

  const gridNodes = useMemo<WindNode[]>(() => {
  if (!weatherGrid) return [];

  return weatherGrid.features
    .filter(
      (feature) =>
        feature.properties.windSpeed !== null &&
        feature.properties.windDirection !== null
    )
    .map((feature) => ({
      lng: feature.geometry.coordinates[0],
      lat: feature.geometry.coordinates[1],
      speed: feature.properties.windSpeed!,
      direction: feature.properties.windDirection!,
    }))
    .filter(
      (point) =>
        Number.isFinite(point.speed) &&
        Number.isFinite(point.direction)
    );
}, [weatherGrid]);

  const placeMarker = useCallback(
  (lng: number, lat: number) => {
    const map = mapRef.current;

    if (!map) return;

    const marker =
      markerRef.current ??
      new maplibregl.Marker({
        color: "#DB91B5",
        scale: 1.1,
      });

    markerRef.current = marker;

    marker.setLngLat([lng, lat]).addTo(map);

    setSelectedCoordinates({
      lat,
      lng,
    });
  },
  []
);

  const selectLocation = useCallback(
    (
      lng: number,
      lat: number,
      name: string,
      zoom = 7
    ) => {
      const map = mapRef.current;

      setSelectedLocation(name);
      setSearchResults([]);
      setMessage("");

      placeMarker(lng, lat);

      map?.flyTo({
        center: [lng, lat],
        zoom,
        speed: 1.3,
        essential: true,
      });
    },
    [placeMarker]
  );

  // INITIALIZE INTERACTIVE MAP

  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    let disposed = false;

    const map = new maplibregl.Map({
      container: mapContainerRef.current,

      style: "https://tiles.openfreemap.org/styles/positron",

      center: [118, -2],

      zoom: 2.35,

      minZoom: 1.3,

      maxZoom: 17,

      attributionControl: false,

      renderWorldCopies: true,
    });

    mapRef.current = map;

    map.addControl(
      new maplibregl.NavigationControl({
        showCompass: true,
        showZoom: true,
      }),
      "top-right"
    );

    map.addControl(
      new maplibregl.ScaleControl({
        maxWidth: 120,
        unit: "metric",
      }),
      "bottom-right"
    );

    map.addControl(
      new maplibregl.AttributionControl({
        compact: true,
      }),
      "bottom-left"
    );

    map.on("load", () => {
      if (disposed) return;

      map.addSource("weather-grid", {
        type: "geojson",
        data: EMPTY_GRID,
      });

      map.addLayer({
        id: "weather-heat",
        type: "circle",
        source: "weather-grid",
        layout: {
          visibility: "none",
        },
        paint: {
          // Directly colour each sample by the actual meteorological value.
          // Viewport sampling makes adjacent soft circles overlap into a field.
          "circle-radius": [
            "interpolate",
            ["linear"],
            ["zoom"],
            1, 18,
            4, 25,
            7, 32,
            10, 39,
            14, 46,
            17, 52,
          ],
          "circle-color": [
            "interpolate", ["linear"], ["get", "temperature"],
            -35, "#8EC7E8",
            0, "#B9E4DE",
            15, "#F4DCA9",
            30, "#EEB0B6",
            45, "#C96FA0",
          ],
          "circle-opacity": 0.56,
          "circle-blur": 0.78,
        },
      });

      map.addSource("pressure-contours", {
        type: "geojson",
        data: EMPTY_PRESSURE_CONTOURS,
      });

      map.addLayer({
        id: "pressure-isobars",
        type: "line",
        source: "pressure-contours",
        layout: {
          visibility: "none",
          "line-cap": "round",
          "line-join": "round",
        },
        paint: {
          "line-color": "#77688F",
          "line-width": [
            "interpolate", ["linear"], ["zoom"],
            2, 0.8,
            8, 1.6,
            13, 2,
          ],
          "line-opacity": 0.78,
          "line-dasharray": [2, 1.5],
        },
      });

      const emptyWind: FeatureCollection<LineString> = {
        type: "FeatureCollection",
        features: [],
      };

      map.addSource("wind-flow", {
        type: "geojson",
        data: emptyWind,
      });

      map.addLayer({
        id: "wind-flow-lines",
        type: "line",
        source: "wind-flow",

        layout: {
          visibility: "none",
          "line-cap": "round",
          "line-join": "round",
        },

        paint: {
          "line-color": "#599DCA",
          "line-width": 1.7,
          "line-opacity": 0.72,
        },
      });

      placeMarker(118, -2);

      setIsMapReady(true);

      map.resize();
    });

    map.on("click", (event) => {
      const lng = event.lngLat.lng;
      const lat = event.lngLat.lat;

      placeMarker(lng, lat);

      setSelectedLocation(
        `Titik peta: ${lat.toFixed(3)}, ${lng.toFixed(3)}`
      );

      setSearchResults([]);
    });

    map.on("error", (event) => {
      console.warn("MapLibre:", event.error?.message);
    });

    return () => {
      disposed = true;

      if (windAnimationRef.current !== null) {
        cancelAnimationFrame(windAnimationRef.current);
      }

      markerRef.current?.remove();
      markerRef.current = null;

      map.remove();

      mapRef.current = null;
    };
  }, [placeMarker]);

  // LOAD WEATHER DATA FOR THE CURRENT MAP VIEWPORT

  const loadWeatherGrid = useCallback(async (forceRefresh = false) => {
    const map = mapRef.current;
    if (!map) return;

    const bounds = map.getBounds();
    const requestId = ++gridRequestIdRef.current;

    gridAbortRef.current?.abort();
    const controller = new AbortController();
    gridAbortRef.current = controller;

    const params = new URLSearchParams({
      west: bounds.getWest().toFixed(3),
      south: bounds.getSouth().toFixed(3),
      east: bounds.getEast().toFixed(3),
      north: bounds.getNorth().toFixed(3),
      zoom: map.getZoom().toFixed(1),
    });
    if (forceRefresh) params.set("refresh", "1");

    try {
      const response = await fetch(`/api/weather/grid?${params.toString()}`, {
        cache: "no-store",
        signal: controller.signal,
      });

      const data = (await response.json()) as WeatherGrid & {
        error?: string;
        detail?: string;
      };

      if (!response.ok) {
        throw new Error(data.detail || data.error || "Data cuaca area peta gagal dimuat.");
      }

      if (
        !Array.isArray(data.features) ||
        !data.meta ||
        !Number.isInteger(data.meta.rows) ||
        !Number.isInteger(data.meta.columns) ||
        data.features.length !== data.meta.rows * data.meta.columns
      ) {
        throw new Error("Format grid cuaca dari server tidak valid.");
      }

      if (requestId !== gridRequestIdRef.current) return;

      setWeatherGrid(data);
      setWeatherStatus("ready");
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;

      if (requestId === gridRequestIdRef.current) {
        console.error("Weather grid:", error);
        setWeatherStatus("error");
      }
    } finally {
      if (requestId === gridRequestIdRef.current) {
        gridAbortRef.current = null;
      }
    }
  }, []);

  // MANUAL WEATHER REFRESH

  const refreshWeatherGrid = useCallback(async () => {
    setIsRefreshing(true);
    try {
      await loadWeatherGrid(true);
    } finally {
      setIsRefreshing(false);
    }
  }, [loadWeatherGrid]);

  // INITIAL LOAD + RELOAD AFTER PAN / ZOOM / LOCATION FLY-TO

  useEffect(() => {
    if (!isMapReady) return;

    const map = mapRef.current;
    if (!map) return;

    let debounceTimer: number | null = null;

    const handleMoveEnd = () => {
      if (debounceTimer !== null) {
        window.clearTimeout(debounceTimer);
      }

      debounceTimer = window.setTimeout(() => {
        void loadWeatherGrid();
      }, 650);
    };

    map.on("moveend", handleMoveEnd);
    void loadWeatherGrid();

    return () => {
      map.off("moveend", handleMoveEnd);
      if (debounceTimer !== null) window.clearTimeout(debounceTimer);
      gridRequestIdRef.current += 1;
      gridAbortRef.current?.abort();
      gridAbortRef.current = null;
    };
  }, [isMapReady, loadWeatherGrid]);

  // CONNECT WEATHER GRID AND PRESSURE ISOBARS TO MAPLIBRE

  useEffect(() => {
    if (!isMapReady || !weatherGrid) return;

    const map = mapRef.current;
    if (!map) return;

    const weatherSource = map.getSource("weather-grid") as GeoJSONSource | undefined;
    weatherSource?.setData(weatherGrid);

    const contourSource = map.getSource("pressure-contours") as GeoJSONSource | undefined;
    contourSource?.setData(pressureContours);
  }, [isMapReady, weatherGrid, pressureContours]);

  // LOAD RAINVIEWER TIMELINE

  useEffect(() => {
    let active = true;

    async function loadRadar() {
      try {
        const response = await fetch(
          "https://api.rainviewer.com/public/weather-maps.json",
          { cache: "no-store" }
        );

        if (!response.ok) {
          throw new Error("Radar API tidak tersedia.");
        }

        const data = (await response.json()) as RainResponse;

        if (!active) return;

        const frames = [...(data.radar?.past ?? [])].sort(
          (a, b) => a.time - b.time
        );

        if (!data.host || frames.length === 0) {
          setRadarStatus("error");
          return;
        }

        setRainHost(data.host);
        setRainFrames(frames);
        setActiveFrame(frames.length - 1);
        setRadarStatus("ready");
      } catch (error) {
        console.error("RainViewer:", error);

        if (active) {
          setRadarStatus("error");
        }
      }
    }

    void loadRadar();

    return () => {
      active = false;
    };
  }, []);

  // UPDATE HEATMAP AND RADAR RASTER LAYERS

  useEffect(() => {
    const map = mapRef.current;

    if (!map || !isMapReady) return;

    const heatVisible =
      activeLayer === "temperature" ||
      activeLayer === "clouds" ||
      activeLayer === "pressure";

    map.setLayoutProperty(
      "weather-heat",
      "visibility",
      heatVisible ? "visible" : "none"
    );

    map.setLayoutProperty(
      "wind-flow-lines",
      "visibility",
      activeLayer === "wind" ? "visible" : "none"
    );

    map.setLayoutProperty(
      "pressure-isobars",
      "visibility",
      activeLayer === "pressure" ? "visible" : "none"
    );

    if (selectedHeatConfig) {
      map.setPaintProperty(
        "weather-heat",
        "circle-color",
        selectedHeatConfig.colors as never
      );
    }

    // Replace the currently selected radar frame.

    if (map.getLayer("rain-overlay")) {
      map.removeLayer("rain-overlay");
    }

    if (map.getSource("rain-source")) {
      map.removeSource("rain-source");
    }

    if (
      activeLayer === "radar" &&
      rainHost &&
      currentFrame
    ) {
      const tileURL =
        `${rainHost}${currentFrame.path}` +
        "/256/{z}/{x}/{y}/2/1_1.png";

      map.addSource("rain-source", {
        type: "raster",
        tiles: [tileURL],
        tileSize: 256,
        minzoom: 0,
        maxzoom: 7,
        attribution: "Weather radar © RainViewer",
      });

      map.addLayer({
        id: "rain-overlay",
        type: "raster",
        source: "rain-source",
        paint: {
          "raster-opacity": 0.76,
          "raster-fade-duration": 0,
        },
      });
    }
  }, [
    activeLayer,
    activeFrame,
    currentFrame,
    rainHost,
    isMapReady,
    selectedHeatConfig,
  ]);

  // ANIMATED WIND FLOW PARTICLES — SPAWNED INSIDE THE CURRENT VIEWPORT

  useEffect(() => {
    const map = mapRef.current;

    if (
      !map ||
      !isMapReady ||
      activeLayer !== "wind" ||
      gridNodes.length === 0
    ) {
      return;
    }

    const source = map.getSource("wind-flow") as GeoJSONSource | undefined;
    if (!source) return;

    const bounds = map.getBounds();
    const west = bounds.getWest();
    const east = Math.min(bounds.getEast(), west + 360);
    const south = Math.max(-78, bounds.getSouth());
    const north = Math.min(78, bounds.getNorth());
    const longitudeSpan = Math.max(0.1, east - west);
    const latitudeSpan = Math.max(0.1, north - south);

    const nearestWind = (lat: number, lng: number) => {
      let nearest = gridNodes[0];
      let minDistance = Infinity;
      const normalizedLng = ((lng + 180) % 360 + 360) % 360 - 180;

      for (const node of gridNodes) {
        let lonDistance = Math.abs(node.lng - normalizedLng);
        if (lonDistance > 180) lonDistance = 360 - lonDistance;

        const distance =
          (node.lat - lat) ** 2 +
          (lonDistance * Math.cos((lat * Math.PI) / 180)) ** 2;

        if (distance < minDistance) {
          minDistance = distance;
          nearest = node;
        }
      }

      return nearest;
    };

    const createParticle = (id: number): Particle => {
      const lat = south + Math.random() * latitudeSpan;
      const lng = west + Math.random() * longitudeSpan;
      const node = nearestWind(lat, lng);

      // Wind direction is the direction the wind comes FROM.
      // Reverse it to show the direction the air mass moves TO.
      const angle = ((node.direction + 180) * Math.PI) / 180;
      const visualStep = Math.max(0.002, Math.min(0.055, node.speed * 0.00135));
      const longitudeCorrection = Math.max(
        0.25,
        Math.cos((lat * Math.PI) / 180)
      );

      return {
        id,
        lat,
        lng,
        dx: (Math.sin(angle) * visualStep) / longitudeCorrection,
        dy: Math.cos(angle) * visualStep,
      };
    };

    const particles: Particle[] = Array.from(
      { length: 190 },
      (_, id) => createParticle(id)
    );

    let previousUpdate = 0;

    const animate = (timestamp: number) => {
      if (timestamp - previousUpdate >= 75) {
        previousUpdate = timestamp;

        const features = particles.map((particle) => {
          let segmentStartLng = particle.lng;
          let segmentStartLat = particle.lat;

          particle.lng += particle.dx;
          particle.lat += particle.dy;

          const outside =
            particle.lng < west ||
            particle.lng > east ||
            particle.lat < south ||
            particle.lat > north;

          if (outside) {
            Object.assign(particle, createParticle(particle.id));
            // Do not draw a long streak from the old position to the respawn.
            segmentStartLng = particle.lng;
            segmentStartLat = particle.lat;
          }

          return {
            type: "Feature" as const,
            properties: { id: particle.id },
            geometry: {
              type: "LineString" as const,
              coordinates: [
                [segmentStartLng, segmentStartLat],
                [particle.lng, particle.lat],
              ],
            },
          };
        });

        source.setData({
          type: "FeatureCollection",
          features,
        });
      }

      windAnimationRef.current = requestAnimationFrame(animate);
    };

    windAnimationRef.current = requestAnimationFrame(animate);

    return () => {
      if (windAnimationRef.current !== null) {
        cancelAnimationFrame(windAnimationRef.current);
        windAnimationRef.current = null;
      }

      source.setData({
        type: "FeatureCollection",
        features: [],
      });
    };
  }, [activeLayer, isMapReady, gridNodes]);

  // PLAY HISTORICAL RADAR TIMELINE

  useEffect(() => {
    if (
      !isPlaying ||
      activeLayer !== "radar" ||
      rainFrames.length < 2
    ) {
      return;
    }

    const interval = window.setInterval(() => {
      setActiveFrame((current) =>
        current >= rainFrames.length - 1 ? 0 : current + 1
      );
    }, 850);

    return () => window.clearInterval(interval);
  }, [isPlaying, activeLayer, rainFrames.length]);

  // GEOCODING / LOCATION SEARCH

  async function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const query = searchValue.trim();

    if (query.length < 2) {
      setMessage("Masukkan minimal dua karakter nama lokasi.");
      return;
    }

    setIsSearching(true);
    setMessage("");
    setSearchResults([]);

    try {
      const params = new URLSearchParams({
        name: query,
        count: "6",
        language: "id",
        format: "json",
      });

      const response = await fetch(
        `https://geocoding-api.open-meteo.com/v1/search?${params}`
      );

      if (!response.ok) {
        throw new Error("Pencarian lokasi gagal.");
      }

      const data = await response.json();

      if (!data.results || data.results.length === 0) {
        setMessage("Lokasi tidak ditemukan. Coba nama kota lain.");
        return;
      }

      setSearchResults(data.results);
    } catch (error) {
      console.error(error);
      setMessage("Terjadi kesalahan saat mencari lokasi.");
    } finally {
      setIsSearching(false);
    }
  }

  function useMyLocation() {
    if (!navigator.geolocation) {
      setMessage("Browser ini tidak mendukung geolokasi.");
      return;
    }

    setIsLocating(true);
    setMessage("");

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude } = position.coords;

        setIsLocating(false);

        selectLocation(
          longitude,
          latitude,
          "Lokasi saya",
          9
        );
      },

      (error) => {
        setIsLocating(false);

        if (error.code === error.PERMISSION_DENIED) {
          setMessage(
            "Izin lokasi ditolak. Aktifkan akses lokasi melalui browser."
          );
        } else {
          setMessage("Lokasi tidak berhasil diperoleh.");
        }
      },

      {
        enableHighAccuracy: false,
        timeout: 12000,
        maximumAge: 300000,
      }
    );
  }

  function selectLayer(layer: LayerKey) {
    setActiveLayer(layer);
    setIsPlaying(false);
  }

  function handleFrameChange(value: string) {
    setActiveFrame(Number(value));
    setIsPlaying(false);
  }

  return (
    <div className="radar-page">
      <header className="radar-header">
        <div className="radar-brand">
          <Link href="/" className="radar-back">
            <ArrowLeft size={19} />
          </Link>

          <div className="radar-brand-icon">
            <CloudSun size={24} />
          </div>

          <div className="radar-brand-name">
            <strong>
              Aurel<span>Peramal</span>Cuaca
            </strong>
            <small>WEATHER INTELLIGENCE</small>
          </div>
        </div>

        <div className="radar-header-right">
          <span className="radar-live-status">
            <span />
            INTERACTIVE MAP
          </span>

          <Link href="/" className="radar-home-link">
            Ringkasan
          </Link>
        </div>
      </header>

      <main className="radar-content">
        <section className="radar-title-row">
          <div>
            <div className="radar-kicker">
              <Compass size={14} />
              EKSPLORASI ATMOSFER GLOBAL
            </div>

            <h1>
              Weather <span>Radar.</span>
            </h1>

            <p>
              Jelajahi kondisi atmosfer dunia melalui peta dan
              visualisasi cuaca interaktif.
            </p>
          </div>

          <div className="radar-data-status">
            <div>
              <span className="status-dot" />
              {radarStatus === "ready"
                ? "Radar terhubung"
                : radarStatus === "loading"
                  ? "Memuat radar..."
                  : "Radar tidak tersedia"}
            </div>

            <div>
              <span className="status-dot blue-dot" />
              {weatherStatus === "ready"
                ? "Data cuaca terhubung"
                : weatherStatus === "loading"
                  ? "Memuat data..."
                  : "Data cuaca bermasalah"}
            </div>
          </div>
        </section>

        {message && (
          <div className="radar-message" role="status">
            <Activity size={16} />
            <span>{message}</span>
            <button
              onClick={() => setMessage("")}
              aria-label="Tutup pesan"
            >
              <X size={16} />
            </button>
          </div>
        )}

        <section className="radar-workspace">
          <div className="radar-map-column">
            <div className="radar-map-stage">
              <div className="radar-map-toolbar">
                <form
                  className="radar-search"
                  onSubmit={handleSearch}
                >
                  {isSearching ? (
                    <LoaderCircle
                      size={18}
                      className="radar-spinner"
                    />
                  ) : (
                    <Search size={18} />
                  )}

                  <input
                    value={searchValue}
                    onChange={(event) => {
                      setSearchValue(event.target.value);
                      setSearchResults([]);
                    }}
                    placeholder="Cari kota, negara, atau lokasi..."
                    aria-label="Cari lokasi di peta"
                  />

                  {searchValue && (
                    <button
                      type="button"
                      className="search-clear"
                      onClick={() => {
                        setSearchValue("");
                        setSearchResults([]);
                      }}
                      aria-label="Hapus pencarian"
                    >
                      <X size={15} />
                    </button>
                  )}

                  <button type="submit" className="search-submit">
                    Cari
                  </button>
                </form>

                {searchResults.length > 0 && (
                  <div className="location-results">
                    {searchResults.map((result) => (
                      <button
                        key={result.id}
                        onClick={() =>
                          selectLocation(
                            result.longitude,
                            result.latitude,
                            [
                              result.name,
                              result.admin1,
                              result.country,
                            ]
                              .filter(Boolean)
                              .join(", "),
                            8
                          )
                        }
                      >
                        <MapPin size={16} />

                        <span>
                          <strong>{result.name}</strong>
                          <small>
                            {[result.admin1, result.country]
                              .filter(Boolean)
                              .join(", ")}
                          </small>
                        </span>
                      </button>
                    ))}
                  </div>
                )}

                <button
                  className="geolocation-button"
                  onClick={useMyLocation}
                  disabled={isLocating}
                  title="Gunakan lokasi saya"
                  aria-label="Gunakan lokasi saya"
                >
                  {isLocating ? (
                    <LoaderCircle
                      size={18}
                      className="radar-spinner"
                    />
                  ) : (
                    <LocateFixed size={19} />
                  )}
                </button>

                <button
                  className="refresh-button"
                  onClick={() => void refreshWeatherGrid()}
                  disabled={isRefreshing}
                  aria-label="Perbarui data cuaca"
                  title="Perbarui data cuaca"
                >
                  <RefreshCw
                    size={17}
                    className={isRefreshing ? "radar-spinner" : ""}
                  />
                </button>
              </div>

              <div
                ref={mapContainerRef}
                className="radar-map-canvas"
                aria-label="Peta cuaca global interaktif"
              />

              {!isMapReady && (
                <div className="map-loading">
                  <LoaderCircle
                    size={27}
                    className="radar-spinner"
                  />
                  <strong>Menyiapkan peta global...</strong>
                  <span>Menghubungkan layanan peta.</span>
                </div>
              )}

              <div className="map-layer-indicator">
                <div>
                  <span className="map-indicator-dot" />
                  LAYER AKTIF
                </div>
                <strong>
                  {selectedLayerInfo?.label ?? "Radar hujan"}
                </strong>
              </div>

              <div className="map-selected-location">
                <MapPin size={14} />
                <span>{selectedLocation}</span>
              </div>
            </div>

            <div className="radar-map-caption">
              <div>
                <span>
                  <span className="caption-dot" />
                  INTERACTIVE GLOBAL WEATHER MAP
                </span>
                <small>
                  Geser untuk menjelajah · Scroll untuk zoom ·
                  Klik peta untuk memilih titik
                </small>
              </div>

              <div className="map-coordinate-info">
                <span>
                  {formatCoordinate(
                    selectedCoordinates.lat,
                    "LU",
                    "LS"
                  )}
                </span>
                <span>
                  {formatCoordinate(
                    selectedCoordinates.lng,
                    "BT",
                    "BB"
                  )}
                </span>
              </div>
            </div>

            <section className="radar-timeline">
              <div className="timeline-heading">
                <div className="timeline-title">
                  <div className="timeline-icon">
                    <Activity size={18} />
                  </div>

                  <div>
                    <strong>Radar Timeline</strong>
                    <span>
                      Rekaman radar dari waktu ke waktu
                    </span>
                  </div>
                </div>

                <span className="timeline-recording">
                  <span />
                  RIWAYAT RADAR
                </span>
              </div>

              <div className="timeline-controls">
                <button
                  className="play-button"
                  onClick={() => setIsPlaying((value) => !value)}
                  disabled={radarStatus !== "ready" || rainFrames.length < 2}
                  aria-label={
                    isPlaying ? "Jeda radar" : "Putar radar"
                  }
                >
                  {isPlaying ? (
                    <Pause size={17} />
                  ) : (
                    <Play size={17} fill="currentColor" />
                  )}
                </button>

                <div className="timeline-slider-area">
                  <div className="timeline-time-labels">
                    <span>
                      {rainFrames.length > 0
                        ? formatTime(rainFrames[0].time)
                        : "--:--"}
                    </span>

                    <strong>
                      {currentFrame
                        ? formatTime(currentFrame.time)
                        : "Memuat..."}
                    </strong>

                    <span>
                      {rainFrames.length > 0
                        ? formatTime(
                            rainFrames[rainFrames.length - 1].time
                          )
                        : "--:--"}
                    </span>
                  </div>

                  <input
                    className="timeline-range"
                    type="range"
                    min={0}
                    max={Math.max(0, rainFrames.length - 1)}
                    value={Math.min(
                      activeFrame,
                      Math.max(0, rainFrames.length - 1)
                    )}
                    onChange={(event) =>
                      handleFrameChange(event.target.value)
                    }
                    disabled={radarStatus !== "ready" || rainFrames.length < 2}
                    aria-label="Waktu rekaman radar"
                  />
                </div>

                <span className="frame-counter">
                  {rainFrames.length > 0
                    ? `${activeFrame + 1}/${rainFrames.length}`
                    : "—"}
                </span>
              </div>

              {radarStatus === "error" ? (
                <div className="timeline-notice">
                  Data radar belum tersedia. Peta dasar tetap dapat digunakan.
                </div>
              ) : (
                <div className="timeline-footer">
                  <span>
                    <Activity size={13} />
                    {currentFrame
                      ? `Waktu radar: ${formatDateTime(currentFrame.time)} WIB`
                      : "Mengambil informasi waktu radar..."}
                  </span>

                  <span>
                    Interval data sekitar 10 menit
                  </span>
                </div>
              )}
            </section>
          </div>

          <aside className="radar-sidebar">
            <section className="radar-control-panel">
              <div className="control-panel-heading">
                <div className="panel-icon">
                  <Layers3 size={18} />
                </div>

                <div>
                  <strong>Weather Layers</strong>
                  <span>Pilih visualisasi atmosfer</span>
                </div>
              </div>

              <div className="layer-options">
                {LAYERS.map((layer) => {
                  const Icon = layer.icon;
                  const selected = activeLayer === layer.id;

                  return (
                    <button
                      key={layer.id}
                      className={`layer-option ${
                        selected ? "layer-selected" : ""
                      }`}
                      onClick={() => selectLayer(layer.id)}
                      aria-pressed={selected}
                    >
                      <span className="layer-icon">
                        <Icon size={19} />
                      </span>

                      <span className="layer-option-text">
                        <strong>{layer.label}</strong>
                        <small>{layer.description}</small>
                      </span>

                      <span className="layer-radio">
                        {selected && <span />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="radar-legend-panel">
              <div className="legend-heading">
                <div>
                  <strong>Legenda peta</strong>
                  <span>
                    {selectedLayerInfo?.label}
                  </span>
                </div>
                <Compass size={18} />
              </div>

              {activeLayer === "radar" && (
                <>
                  <div className="legend-gradient radar-gradient" />

                  <div className="legend-values">
                    <span>Ringan</span>
                    <span>Sedang</span>
                    <span>Lebat</span>
                  </div>

                  <p>Intensitas pantulan radar presipitasi.</p>
                </>
              )}

              {activeLayer === "wind" && (
                <>
                  <div className="wind-legend-visual">
                    <Wind size={25} />
                    <span>Aliran bergerak</span>
                  </div>

                  <p>
                    Partikel bergerak mengikuti arah dan kecepatan
                    angin pada sampel model cuaca.
                  </p>
                </>
              )}

              {selectedHeatConfig && (
                <>
                  <div className={`legend-gradient ${activeLayer}-gradient`} />

                  <div className="legend-values">
                    <span>{selectedHeatConfig.left}</span>
                    <span>{selectedHeatConfig.middle}</span>
                    <span>{selectedHeatConfig.right}</span>
                  </div>

                  <p>
                    {selectedHeatConfig.title} dari grid model pada area peta yang sedang dilihat.
                    Warna mewakili nilai sampel, dengan transisi visual antar titik.
                  </p>
                  {activeLayer === "pressure" && (
                    <div className="pressure-isobar-legend">
                      <span />
                      Garis isobar tekanan
                    </div>
                  )}
                </>
              )}
            </section>

            <section className="radar-location-panel">
              <div className="location-panel-heading">
                <div className="panel-icon pink-panel-icon">
                  <MapPin size={18} />
                </div>

                <div>
                  <strong>Lokasi terpilih</strong>
                  <span>Titik yang sedang diamati</span>
                </div>
              </div>

              <strong className="selected-location-name">
                {selectedLocation}
              </strong>

              <div className="coordinates-list">
                <div>
                  <span>Lintang</span>
                  <strong>
                    {selectedCoordinates.lat.toFixed(4)}°
                  </strong>
                </div>

                <div>
                  <span>Bujur</span>
                  <strong>
                    {selectedCoordinates.lng.toFixed(4)}°
                  </strong>
                </div>
              </div>

              <button
                className="reset-location"
                onClick={() => {
                  selectLocation(
                    118,
                    -2,
                    "Indonesia",
                    2.35
                  );
                }}
              >
                <Crosshair size={15} />
                Kembali ke Indonesia
              </button>
            </section>

            <section className="radar-source-panel">
              <span className="source-status-dot" />
              <div>
                <strong>
                  {weatherStatus === "ready"
                    ? "Data cuaca tersedia"
                    : weatherStatus === "loading"
                      ? "Menghubungkan data..."
                      : "Data cuaca tidak tersedia"}
                </strong>

                <small>
                  Sampel area peta: {weatherGrid?.meta?.pointCount ?? weatherGrid?.features.length ?? 0} titik
                </small>
              </div>
            </section>
          </aside>
        </section>

        <section className="radar-bottom-info">
          <div className="radar-info-card">
            <div className="info-card-icon blue-info">
              <CloudRain size={21} />
            </div>

            <div>
              <strong>Radar presipitasi</strong>
              <span>Data historis RainViewer</span>
            </div>
          </div>

          <div className="radar-info-card">
            <div className="info-card-icon purple-info">
              <Wind size={21} />
            </div>

            <div>
              <strong>Visualisasi angin</strong>
              <span>Vektor arah angin dari Open-Meteo</span>
            </div>
          </div>

          <div className="radar-info-card">
            <div className="info-card-icon pink-info">
              <Thermometer size={21} />
            </div>

            <div>
              <strong>Cuaca global</strong>
              <span>Suhu, awan, dan tekanan udara</span>
            </div>
          </div>
        </section>

        <div className="radar-data-disclaimer">
          <Activity size={15} />
          <p>
            Layer non-radar mengambil sampel model Open-Meteo pada area peta yang sedang terlihat dan diperbarui setelah peta digeser atau diperbesar. Warna di antara titik merupakan transisi visual, bukan pengukuran langsung pada setiap koordinat. Partikel angin dipercepat untuk visualisasi. Garis isobar dihitung dari sampel tekanan. Radar hujan tetap menggunakan rekaman raster RainViewer.
          </p>
        </div>
      </main>

      <footer className="radar-footer">
        <div>
          <strong>AurelPeramalCuaca</strong>
          <span>Memahami langit, menemani setiap langkah.</span>
        </div>

        <div className="radar-attributions">
  <a
    href="https://open-meteo.com/"
    target="_blank"
    rel="noreferrer"
  >
    Weather data by Open-Meteo
  </a>

  <a
    href="https://www.rainviewer.com/"
    target="_blank"
    rel="noreferrer"
  >
    Weather data by RainViewer
  </a>

  <a
    href="https://openfreemap.org/"
    target="_blank"
    rel="noreferrer"
  >
    Map tiles by OpenFreeMap
  </a>
</div>

        <span>© 2026 AurelPeramalCuaca</span>
      </footer>
    </div>
  );
}