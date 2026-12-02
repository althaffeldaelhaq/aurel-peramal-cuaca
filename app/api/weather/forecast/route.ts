import { cacheLife } from "next/cache";

async function requestForecast(
  latitude: number,
  longitude: number
) {
  const params = new URLSearchParams({
    latitude: String(latitude),
    longitude: String(longitude),

    current: [
      "temperature_2m",
      "relative_humidity_2m",
      "apparent_temperature",
      "is_day",
      "precipitation",
      "rain",
      "showers",
      "weather_code",
      "cloud_cover",
      "pressure_msl",
      "surface_pressure",
      "wind_speed_10m",
      "wind_direction_10m",
      "wind_gusts_10m",
    ].join(","),

    hourly: [
      "temperature_2m",
      "relative_humidity_2m",
      "apparent_temperature",
      "precipitation_probability",
      "precipitation",
      "rain",
      "showers",
      "weather_code",
      "cloud_cover",
      "pressure_msl",
      "surface_pressure",
      "visibility",
      "uv_index",
      "wind_speed_10m",
      "wind_direction_10m",
      "wind_gusts_10m",
    ].join(","),

    daily: [
      "weather_code",
      "temperature_2m_max",
      "temperature_2m_min",
      "apparent_temperature_max",
      "apparent_temperature_min",
      "sunrise",
      "sunset",
      "uv_index_max",
      "precipitation_sum",
      "rain_sum",
      "precipitation_probability_max",
      "wind_speed_10m_max",
      "wind_gusts_10m_max",
      "wind_direction_10m_dominant",
    ].join(","),

    timezone: "auto",
    forecast_days: "7",
    wind_speed_unit: "kmh",
    precipitation_unit: "mm",
    temperature_unit: "celsius",
    cell_selection: "land",
  });

  const response = await fetch(
    `https://api.open-meteo.com/v1/forecast?${params}`,
    {
      cache: "no-store",
      signal: AbortSignal.timeout(20000),
    }
  );

  if (!response.ok) {
    throw new Error(
      `Open-Meteo HTTP ${response.status}`
    );
  }

  const data = await response.json();

  return {
    latitude: data.latitude,
    longitude: data.longitude,
    elevation: data.elevation,
    timezone: data.timezone,
    timezoneAbbreviation: data.timezone_abbreviation,
    utcOffsetSeconds: data.utc_offset_seconds,
    current: data.current,
    currentUnits: data.current_units,
    hourly: data.hourly,
    hourlyUnits: data.hourly_units,
    daily: data.daily,
    dailyUnits: data.daily_units,
    source: "Open-Meteo",
    updatedAt: new Date().toISOString(),
  };
}

async function getCachedForecast(
  latitude: number,
  longitude: number
) {
  "use cache";

  cacheLife({
    stale: 300,
    revalidate: 900,
    expire: 3600,
  });

  return requestForecast(latitude, longitude);
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);

  const rawLat = searchParams.get("latitude");
  const rawLon = searchParams.get("longitude");

  const latitude = Number(rawLat);
  const longitude = Number(rawLon);

  if (
    rawLat === null ||
    rawLon === null ||
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    return Response.json(
      { error: "Koordinat tidak valid." },
      { status: 400 }
    );
  }

  const lat = Number(latitude.toFixed(4));
  const lon = Number(longitude.toFixed(4));

  const forceRefresh = searchParams.get("refresh") === "1";

  try {
    const data = forceRefresh
      ? await requestForecast(lat, lon)
      : await getCachedForecast(lat, lon);

    return Response.json(data, {
      headers: {
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    console.error("Forecast API:", error);

    return Response.json(
      { error: "Data cuaca tidak berhasil dimuat." },
      { status: 502 }
    );
  }
}