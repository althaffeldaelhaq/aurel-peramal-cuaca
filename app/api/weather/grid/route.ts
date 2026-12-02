import { cacheLife } from "next/cache";

type GridPoint = {
  latitude: number;
  longitude: number;
};

type CurrentWeather = {
  time?: string;
  temperature_2m?: number | null;
  precipitation?: number | null;
  cloud_cover?: number | null;
  pressure_msl?: number | null;
  wind_speed_10m?: number | null;
  wind_direction_10m?: number | null;
};

type WeatherResponse = {
  current?: CurrentWeather;
};

type WeatherFeature = {
  type: "Feature";
  geometry: {
    type: "Point";
    coordinates: [number, number];
  };
  properties: {
    temperature: number | null;
    precipitation: number | null;
    cloudCover: number | null;
    pressure: number | null;
    windSpeed: number | null;
    windDirection: number | null;
  };
};

const OPEN_METEO_URL = "https://api.open-meteo.com/v1/forecast";
const CHUNK_SIZE = 150;
const MAX_GRID_POINTS = 520;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function normalizeLongitude(value: number): number {
  return ((value + 180) % 360 + 360) % 360 - 180;
}

function roundCoordinate(value: number): number {
  return Number(value.toFixed(3));
}

function getResolution(zoom: number) {
  // Keep the request below Open-Meteo's multi-coordinate limit while
  // increasing local detail as the user zooms in.
  const columns = Math.round(clamp(16 + zoom * 1.15, 18, 28));
  const rows = Math.round(clamp(columns * 0.62, 10, 18));

  return { columns, rows };
}

function createGridCoordinates(
  west: number,
  south: number,
  east: number,
  north: number,
  columns: number,
  rows: number
): GridPoint[] {
  const longitudeSpan = clamp(east - west, 0.01, 360);
  const latSouth = clamp(south, -84, 84);
  const latNorth = clamp(north, -84, 84);
  const latitudeSpan = Math.max(0.01, latNorth - latSouth);
  const points: GridPoint[] = [];

  // Row-major order (south to north, west to east) is preserved. The radar
  // page uses this order to derive pressure isolines from the sampled grid.
  for (let row = 0; row < rows; row += 1) {
    const latitude = latSouth + (latitudeSpan * row) / (rows - 1);

    for (let column = 0; column < columns; column += 1) {
      const unwrappedLongitude = west + (longitudeSpan * column) / (columns - 1);

      points.push({
        latitude: roundCoordinate(latitude),
        longitude: roundCoordinate(normalizeLongitude(unwrappedLongitude)),
      });
    }
  }

  return points;
}

async function fetchWeatherChunk(
  points: GridPoint[]
): Promise<{ features: WeatherFeature[]; generatedAt: string | null }> {
  const params = new URLSearchParams({
    latitude: points.map((point) => point.latitude.toFixed(3)).join(","),
    longitude: points.map((point) => point.longitude.toFixed(3)).join(","),
    current: [
      "temperature_2m",
      "precipitation",
      "cloud_cover",
      "pressure_msl",
      "wind_speed_10m",
      "wind_direction_10m",
    ].join(","),
    wind_speed_unit: "kmh",
    temperature_unit: "celsius",
    precipitation_unit: "mm",
    timezone: "UTC",
  });

  const response = await fetch(`${OPEN_METEO_URL}?${params.toString()}`, {
    cache: "no-store",
    signal: AbortSignal.timeout(25_000),
  });

  if (!response.ok) {
    throw new Error(`Open-Meteo HTTP ${response.status}`);
  }

  const payload = (await response.json()) as WeatherResponse | WeatherResponse[];
  const results = Array.isArray(payload) ? payload : [payload];

  if (results.length !== points.length) {
    throw new Error(
      `Open-Meteo returned ${results.length} locations for ${points.length} requested points.`
    );
  }

  const features = points.map((point, index): WeatherFeature => {
    const current = results[index]?.current;

    return {
      type: "Feature",
      geometry: {
        type: "Point",
        coordinates: [point.longitude, point.latitude],
      },
      properties: {
        temperature: current?.temperature_2m ?? null,
        precipitation: current?.precipitation ?? null,
        cloudCover: current?.cloud_cover ?? null,
        pressure: current?.pressure_msl ?? null,
        windSpeed: current?.wind_speed_10m ?? null,
        windDirection: current?.wind_direction_10m ?? null,
      },
    };
  });

  return {
    features,
    generatedAt: results.find((item) => item.current?.time)?.current?.time ?? null,
  };
}

async function buildWeatherGrid(
  west: number,
  south: number,
  east: number,
  north: number,
  zoom: number
) {
  const { columns, rows } = getResolution(zoom);
  const coordinates = createGridCoordinates(
    west,
    south,
    east,
    north,
    columns,
    rows
  );

  if (coordinates.length > MAX_GRID_POINTS) {
    throw new Error("Weather grid exceeds the configured point limit.");
  }

  const chunks: GridPoint[][] = [];
  for (let index = 0; index < coordinates.length; index += CHUNK_SIZE) {
    chunks.push(coordinates.slice(index, index + CHUNK_SIZE));
  }

  // Request manageable batches in parallel instead of one oversized URL.
  const chunkResults = await Promise.all(chunks.map(fetchWeatherChunk));
  const features = chunkResults.flatMap((result) => result.features);

  return {
    type: "FeatureCollection" as const,
    features,
    meta: {
      west,
      south,
      east,
      north,
      zoom,
      columns,
      rows,
      pointCount: features.length,
      resolution: "viewport-grid",
    },
    generatedAt: chunkResults.find((result) => result.generatedAt)?.generatedAt ?? null,
    updatedAt: new Date().toISOString(),
    source: "Open-Meteo",
  };
}

async function getCachedWeatherGrid(
  west: number,
  south: number,
  east: number,
  north: number,
  zoom: number
) {
  "use cache";

  cacheLife({
    stale: 120,
    revalidate: 300,
    expire: 1800,
  });

  return buildWeatherGrid(west, south, east, north, zoom);
}

function readCoordinate(
  searchParams: URLSearchParams,
  key: string,
  fallback: number
): number {
  const raw = searchParams.get(key);
  if (raw === null) return fallback;

  return Number(raw);
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);

  try {
    // Backward-compatible global view. The updated radar page will send
    // the actual map bounds and zoom on initial load and after every moveend.
    const west = readCoordinate(searchParams, "west", -180);
    const south = readCoordinate(searchParams, "south", -80);
    const east = readCoordinate(searchParams, "east", 180);
    const north = readCoordinate(searchParams, "north", 80);
    const zoom = readCoordinate(searchParams, "zoom", 2.35);

    if (
      ![west, south, east, north, zoom].every(Number.isFinite) ||
      west < -540 || west > 540 ||
      east < -540 || east > 540 ||
      south < -90 || south > 90 ||
      north < -90 || north > 90 ||
      south >= north ||
      east <= west ||
      zoom < 0 || zoom > 24
    ) {
      return Response.json(
        { error: "Batas peta atau tingkat zoom tidak valid." },
        { status: 400 }
      );
    }

    const safeWest = roundCoordinate(west);
    const safeSouth = roundCoordinate(south);
    const safeEast = roundCoordinate(east);
    const safeNorth = roundCoordinate(north);
    const safeZoom = Number(zoom.toFixed(1));

    const forceRefresh = searchParams.get("refresh") === "1";
    const getGrid = forceRefresh ? buildWeatherGrid : getCachedWeatherGrid;
    const data = await getGrid(
      safeWest,
      safeSouth,
      safeEast,
      safeNorth,
      safeZoom
    );

    return Response.json(data, {
      headers: {
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    console.error("Weather grid error:", error);

    const message = error instanceof Error ? error.message : "Unknown error";

    return Response.json(
      {
        error: "Data cuaca pada area peta tidak berhasil dimuat.",
        detail: process.env.NODE_ENV === "development" ? message : undefined,
      },
      { status: 502 }
    );
  }
}