import { cacheLife } from "next/cache";

type BmkgLocation = {
  adm4: string;
  desa: string;
  kecamatan: string;
  kotkab: string;
  provinsi: string;
  lat: number | null;
  lon: number | null;
  timezone: string | null;
};

function normalizeLocations(raw: unknown): BmkgLocation[] {
  let records: Record<string, unknown>[] = [];

  if (Array.isArray(raw)) {
    records = raw as Record<string, unknown>[];
  } else if (raw && typeof raw === "object") {
    const data = raw as Record<string, unknown>;

    const candidate =
  data.results ??
  data.data ??
  data.locations ??
  data.lokasi ??
  data.wilayah;

    if (Array.isArray(candidate)) {
      records = candidate as Record<string, unknown>[];
    } else if (candidate && typeof candidate === "object") {
      records = [candidate as Record<string, unknown>];
    } else if (typeof data.adm4 === "string") {
      records = [data];
    }
  }

  return records
    .filter(
      (item) =>
        typeof item.adm4 === "string" &&
        /^\d{2}\.\d{2}\.\d{2}\.\d{4}$/.test(item.adm4)
    )
    .map((item) => ({
      adm4: String(item.adm4),
      desa: String(item.desa ?? ""),
      kecamatan: String(item.kecamatan ?? ""),
      kotkab: String(item.kotkab ?? ""),
      provinsi: String(item.provinsi ?? ""),
      lat:
        item.lat == null ? null : Number(item.lat),
      lon:
        item.lon == null
          ? item.lng == null
            ? null
            : Number(item.lng)
          : Number(item.lon),
      timezone: String(item.timezone ?? "") || null,
    }));
}

async function searchByName(keyword: string) {
  "use cache";

  cacheLife({
    stale: 3600,
    revalidate: 21600,
    expire: 86400,
  });

  const url =
    "https://cuaca.bmkg.go.id/api/df/v1/adm/search?keyword=" +
    encodeURIComponent(keyword);

  const response = await fetch(url, {
    headers: {
      Accept: "application/json",
      Referer: "https://cuaca.bmkg.go.id/",
      "User-Agent": "Mozilla/5.0",
    },
    signal: AbortSignal.timeout(15000),
  });

  if (!response.ok) {
    throw new Error(`BMKG search HTTP ${response.status}`);
  }

  return normalizeLocations(await response.json());
}

async function searchByCoordinates(
  latitude: number,
  longitude: number
) {
  "use cache";

  cacheLife({
    stale: 3600,
    revalidate: 21600,
    expire: 86400,
  });

  const params = new URLSearchParams({
    lat: String(latitude),
    lon: String(longitude),
  });

  const response = await fetch(
    `https://cuaca.bmkg.go.id/api/df/v1/adm/coord?${params}`,
    {
      headers: {
        Accept: "application/json",
        Referer: "https://cuaca.bmkg.go.id/",
        "User-Agent": "Mozilla/5.0",
      },
      signal: AbortSignal.timeout(15000),
    }
  );

  if (!response.ok) {
    throw new Error(`BMKG coordinate HTTP ${response.status}`);
  }

  return normalizeLocations(await response.json());
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);

  const rawLat = searchParams.get("lat");
  const rawLon = searchParams.get("lon");
  const query = searchParams.get("q")?.trim();

  const hasCoordinates = rawLat !== null && rawLon !== null;

  try {
    if (hasCoordinates) {
      const latitude = Number(rawLat);
      const longitude = Number(rawLon);

      if (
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

      const results = await searchByCoordinates(
        latitude,
        longitude
      );

      return Response.json({
        mode: "coordinates",
        query: { latitude, longitude },
        count: results.length,
        results,
        source: "BMKG location service",
        experimental: true,
      });
    }

    if (!query || query.length < 2 || query.length > 100) {
      return Response.json(
        { error: "Masukkan nama desa atau kelurahan." },
        { status: 400 }
      );
    }

    const results = await searchByName(query);

    return Response.json({
      mode: "search",
      query,
      count: results.length,
      results,
      source: "BMKG location service",
      experimental: true,
    });
  } catch (error) {
    console.error("BMKG location error:", error);

    return Response.json(
      {
        error: "Layanan pencarian wilayah BMKG sedang tidak tersedia.",
        results: [],
        experimental: true,
      },
      { status: 502 }
    );
  }
}