import { cacheLife } from "next/cache";

type GeocodingResult = {
  id: number;
  name: string;
  latitude: number;
  longitude: number;
  elevation?: number;
  timezone?: string;
  feature_code?: string;
  country_code?: string;
  country?: string;
  admin1?: string;
  admin2?: string;
  admin3?: string;
};

async function searchLocations(query: string) {
  "use cache";

  cacheLife({
    stale: 3600,
    revalidate: 86400,
    expire: 604800,
  });

  const params = new URLSearchParams({
    name: query,
    count: "8",
    language: "id",
    format: "json",
  });

  const response = await fetch(
    `https://geocoding-api.open-meteo.com/v1/search?${params}`,
    {
      signal: AbortSignal.timeout(12000),
    }
  );

  if (!response.ok) {
    throw new Error(
      `Geocoding service returned ${response.status}`
    );
  }

  const data = await response.json();

  const results: GeocodingResult[] = (
    data.results ?? []
  ).map((item: GeocodingResult) => ({
    id: item.id,
    name: item.name,
    latitude: item.latitude,
    longitude: item.longitude,
    elevation: item.elevation,
    timezone: item.timezone,
    feature_code: item.feature_code,
    country_code: item.country_code,
    country: item.country,
    admin1: item.admin1,
    admin2: item.admin2,
    admin3: item.admin3,
  }));

  return {
    query,
    count: results.length,
    results,
    source: "Open-Meteo Geocoding",
  };
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);

  const query = searchParams.get("q")?.trim();

  if (!query || query.length < 2) {
    return Response.json(
      { error: "Masukkan minimal dua karakter lokasi." },
      { status: 400 }
    );
  }

  if (query.length > 100) {
    return Response.json(
      { error: "Nama lokasi terlalu panjang." },
      { status: 400 }
    );
  }

  try {
    return Response.json(
      await searchLocations(query)
    );
  } catch (error) {
    console.error("Geocoding error:", error);

    return Response.json(
      { error: "Pencarian lokasi gagal." },
      { status: 502 }
    );
  }
}