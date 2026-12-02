import { NextRequest, NextResponse } from "next/server";

const WINDY_API_URL =
  "https://api.windy.com/webcams/api/v3/webcams";

type Place = {
  name: string;
  latitude: number;
  longitude: number;
  country?: string;
  radius: number;
};

const SPECIAL_PLACES: Record<string, Place> = {
  "swiss alps": {
    name: "Swiss Alps",
    latitude: 46.8182,
    longitude: 8.2275,
    country: "Switzerland",
    radius: 180,
  },
};

async function findPlace(query: string): Promise<Place | null> {
  const normalized = query.trim().toLowerCase();

  if (SPECIAL_PLACES[normalized]) {
    return SPECIAL_PLACES[normalized];
  }

  const geoUrl = new URL(
    "https://geocoding-api.open-meteo.com/v1/search"
  );

  geoUrl.searchParams.set("name", query);
  geoUrl.searchParams.set("count", "1");
  geoUrl.searchParams.set("language", "en");
  geoUrl.searchParams.set("format", "json");

  const response = await fetch(geoUrl, { cache: "no-store" });

  if (!response.ok) {
    throw new Error("Location search service is unavailable.");
  }

  const data = await response.json();
  const result = data.results?.[0];

  if (!result) return null;

  return {
    name: result.name,
    latitude: result.latitude,
    longitude: result.longitude,
    country: result.country,
    radius: 100,
  };
}

export async function GET(request: NextRequest) {
  try {
    const apiKey = process.env.WINDY_WEBCAMS_API_KEY;

    if (!apiKey) {
      return NextResponse.json(
        { error: "WINDY_WEBCAMS_API_KEY belum diatur di .env.local." },
        { status: 500 }
      );
    }

    const query = request.nextUrl.searchParams.get("q")?.trim() ?? "";

    if (query.length === 1 || query.length > 100) {
      return NextResponse.json(
        { error: "Masukkan nama lokasi minimal 2 karakter." },
        { status: 400 }
      );
    }

    const params = new URLSearchParams({
      limit: "50",
      sortKey: "popularity",
      sortDirection: "desc",
      include: "categories,images,location,player,urls",
      lang: "en",
    });

    let destination: Place | null = null;

    if (query.length >= 2) {
      destination = await findPlace(query);

      if (!destination) {
        return NextResponse.json(
          { error: `Lokasi "${query}" tidak ditemukan.` },
          { status: 404 }
        );
      }

      params.set(
        "nearby",
        `${destination.latitude},${destination.longitude},${destination.radius}`
      );
    }

    const windyUrl = `${WINDY_API_URL}?${params.toString()}`;

    const response = await fetch(windyUrl, {
      headers: {
        "x-windy-api-key": apiKey,
      },
      cache: "no-store",
    });

    if (!response.ok) {
      const detail = await response.text();

      console.error("Windy Webcams API error:", response.status, detail);

      return NextResponse.json(
        {
          error:
            response.status === 401 || response.status === 403
              ? "API key Windy tidak valid atau belum aktif."
              : `Windy API error (${response.status}).`,
        },
        { status: response.status }
      );
    }

    const data = await response.json();

    return NextResponse.json(
      {
        total: data.total ?? 0,
        webcams: data.webcams ?? [],
        destination,
        fetchedAt: new Date().toISOString(),
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (error) {
    console.error("Webcams route error:", error);

    return NextResponse.json(
      { error: "Gagal mengambil data webcam. Coba lagi." },
      { status: 500 }
    );
  }
}