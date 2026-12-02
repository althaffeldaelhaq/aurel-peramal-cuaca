import { cacheLife } from "next/cache";

type RawBmkgSlot = {
  local_datetime?: string;
  utc_datetime?: string;
  analysis_date?: string;
  t?: number;
  hu?: number;
  weather?: number;
  weather_desc?: string;
  weather_desc_en?: string;
  ws?: number;
  wd?: string;
  wd_deg?: number;
  tcc?: number;
  tp?: number;
  vs?: number;
  vs_text?: string;
  image?: string;
};

type BmkgRawResponse = {
  lokasi?: Record<string, unknown>;

  data?: Array<{
    lokasi?: Record<string, unknown>;
    cuaca?: RawBmkgSlot[][] | RawBmkgSlot[];
  }>;
};

async function getBmkgForecast(adm4: string) {
  "use cache";

  cacheLife({
    stale: 1800,
    revalidate: 21600,
    expire: 43200,
  });

  const url =
    "https://api.bmkg.go.id/publik/prakiraan-cuaca?adm4=" +
    encodeURIComponent(adm4);

  const response = await fetch(url, {
    headers: {
      Accept: "application/json",
    },
    signal: AbortSignal.timeout(20000),
  });

  if (!response.ok) {
    throw new Error(`BMKG forecast error: ${response.status}`);
  }

  const raw = (await response.json()) as BmkgRawResponse;

  const group = raw.data?.[0];

  if (!group || !group.cuaca) {
    throw new Error("BMKG forecast data is unavailable.");
  }

  const rawSlots = group.cuaca.flat(2);

  const forecast = rawSlots.map((slot) => ({
    localDatetime: slot.local_datetime ?? null,
    utcDatetime: slot.utc_datetime ?? null,

    temperature: slot.t ?? null,
    humidity: slot.hu ?? null,

    weatherCode: slot.weather ?? null,
    weatherDescription: slot.weather_desc ?? "Tidak tersedia",
    weatherDescriptionEn: slot.weather_desc_en ?? null,

    windSpeed: slot.ws ?? null,
    windDirection: slot.wd ?? null,
    windDirectionDegrees: slot.wd_deg ?? null,

    cloudCover: slot.tcc ?? null,
    precipitation: slot.tp ?? null,

    visibility: slot.vs ?? null,
    visibilityText: slot.vs_text ?? null,

    icon: slot.image ?? null,
    analysisDate: slot.analysis_date ?? null,
  }));

  const location = raw.lokasi ?? group.lokasi ?? null;

  if (!forecast.length || !location) {
    throw new Error("Invalid BMKG forecast payload.");
  }

  return {
    source: "BMKG",
    adm4,

    location,

    forecast,

    analysisDate:
      forecast.find((item) => item.analysisDate)?.analysisDate ??
      null,

    fetchedAt: new Date().toISOString(),

    attribution: {
      name: "Badan Meteorologi, Klimatologi, dan Geofisika",
      url: "https://www.bmkg.go.id/",
    },
  };
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);

  const adm4 = searchParams.get("adm4")?.trim();

  if (!adm4 || !/^\d{2}\.\d{2}\.\d{2}\.\d{4}$/.test(adm4)) {
    return Response.json(
      {
        error: "Kode adm4 tidak valid.",
        example: "31.71.03.1001",
      },
      { status: 400 }
    );
  }

  try {
    const data = await getBmkgForecast(adm4);

    return Response.json(data);
  } catch (error) {
    console.error("BMKG forecast:", error);

    return Response.json(
      {
        error: "Prakiraan BMKG tidak berhasil dimuat.",
      },
      { status: 502 }
    );
  }
}