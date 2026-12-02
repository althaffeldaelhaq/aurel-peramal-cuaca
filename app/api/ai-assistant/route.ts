import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

type LocationInput = {
  name?: unknown;
  country?: unknown;
  admin1?: unknown;
  latitude?: unknown;
  longitude?: unknown;
  timezone?: unknown;
};

type HistoryItem = {
  role?: unknown;
  content?: unknown;
};

type OpenMeteoForecast = {
  timezone?: string;
  current?: {
    time?: string;
    temperature_2m?: number;
    relative_humidity_2m?: number;
    apparent_temperature?: number;
    is_day?: number;
    precipitation?: number;
    rain?: number;
    showers?: number;
    weather_code?: number;
    cloud_cover?: number;
    pressure_msl?: number;
    surface_pressure?: number;
    wind_speed_10m?: number;
    wind_direction_10m?: number;
    wind_gusts_10m?: number;
  };
  hourly?: {
    time?: string[];
    temperature_2m?: number[];
    precipitation_probability?: number[];
    precipitation?: number[];
    weather_code?: number[];
    wind_speed_10m?: number[];
    wind_gusts_10m?: number[];
    relative_humidity_2m?: number[];
    visibility?: number[];
    uv_index?: number[];
  };
  daily?: {
    time?: string[];
    weather_code?: number[];
    temperature_2m_max?: number[];
    temperature_2m_min?: number[];
    precipitation_probability_max?: number[];
    precipitation_sum?: number[];
    uv_index_max?: number[];
    wind_speed_10m_max?: number[];
    sunrise?: string[];
    sunset?: string[];
  };
  current_units?: Record<string, string>;
  hourly_units?: Record<string, string>;
  daily_units?: Record<string, string>;
};

const OPEN_METEO_FORECAST_URL = "https://api.open-meteo.com/v1/forecast";
const OPEN_METEO_GEOCODING_URL = "https://geocoding-api.open-meteo.com/v1/search";
const GEMINI_INTERACTIONS_URL = "https://generativelanguage.googleapis.com/v1beta/interactions";
const MAX_MESSAGE_LENGTH = 1200;
const MAX_HISTORY_ITEMS = 10;

function jsonError(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

function isValidCoordinate(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;
}

function cleanText(value: unknown, maxLength: number): string {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

function weatherCodeLabel(code: number | undefined): string {
  if (typeof code !== "number") return "Tidak tersedia";
  if (code === 0) return "Cerah";
  if ([1, 2].includes(code)) return "Cerah berawan";
  if (code === 3) return "Berawan";
  if ([45, 48].includes(code)) return "Berkabut";
  if ([51, 53, 55].includes(code)) return "Gerimis";
  if ([56, 57].includes(code)) return "Gerimis membeku";
  if ([61, 63, 65].includes(code)) return "Hujan";
  if ([66, 67].includes(code)) return "Hujan membeku";
  if ([71, 73, 75, 77].includes(code)) return "Salju";
  if ([80, 81, 82].includes(code)) return "Hujan lokal";
  if ([85, 86].includes(code)) return "Hujan salju";
  if ([95, 96, 99].includes(code)) return "Badai petir";
  return "Kondisi tidak diketahui";
}

function getNextHours(forecast: OpenMeteoForecast, count = 12) {
  const hourly = forecast.hourly;
  if (!hourly?.time?.length) return [];

  const currentTime = forecast.current?.time;
  let startIndex = currentTime
    ? hourly.time.findIndex((time) => time >= currentTime)
    : 0;
  if (startIndex < 0) startIndex = 0;

  return hourly.time.slice(startIndex, startIndex + count).map((time, offset) => {
    const index = startIndex + offset;
    return {
      time,
      temperatureC: hourly.temperature_2m?.[index] ?? null,
      precipitationProbabilityPercent: hourly.precipitation_probability?.[index] ?? null,
      precipitationMm: hourly.precipitation?.[index] ?? null,
      condition: weatherCodeLabel(hourly.weather_code?.[index]),
      windKmh: hourly.wind_speed_10m?.[index] ?? null,
      windGustKmh: hourly.wind_gusts_10m?.[index] ?? null,
      humidityPercent: hourly.relative_humidity_2m?.[index] ?? null,
      visibilityMeters: hourly.visibility?.[index] ?? null,
      uvIndex: hourly.uv_index?.[index] ?? null,
    };
  });
}

function getDailySummary(forecast: OpenMeteoForecast) {
  const daily = forecast.daily;
  if (!daily?.time?.length) return [];

  return daily.time.slice(0, 3).map((date, index) => ({
    date,
    condition: weatherCodeLabel(daily.weather_code?.[index]),
    temperatureMaxC: daily.temperature_2m_max?.[index] ?? null,
    temperatureMinC: daily.temperature_2m_min?.[index] ?? null,
    precipitationProbabilityMaxPercent: daily.precipitation_probability_max?.[index] ?? null,
    precipitationSumMm: daily.precipitation_sum?.[index] ?? null,
    uvIndexMax: daily.uv_index_max?.[index] ?? null,
    windSpeedMaxKmh: daily.wind_speed_10m_max?.[index] ?? null,
    sunrise: daily.sunrise?.[index] ?? null,
    sunset: daily.sunset?.[index] ?? null,
  }));
}

function makeRiskIndicators(hours: ReturnType<typeof getNextHours>, current: OpenMeteoForecast["current"]) {
  const rainProbabilityMax = Math.max(
    0,
    ...hours.map((hour) => hour.precipitationProbabilityPercent ?? 0),
  );
  const gustMax = Math.max(
    current?.wind_gusts_10m ?? 0,
    ...hours.map((hour) => hour.windGustKmh ?? 0),
  );
  const temperatureMax = Math.max(
    current?.temperature_2m ?? -99,
    ...hours.map((hour) => hour.temperatureC ?? -99),
  );
  const uvMax = Math.max(0, ...hours.map((hour) => hour.uvIndex ?? 0));
  const rainTotal = hours.reduce((total, hour) => total + (hour.precipitationMm ?? 0), 0);

  const indicators: string[] = [];
  if (rainProbabilityMax >= 70) indicators.push(`Peluang hujan tinggi dalam 12 jam (maksimum ${rainProbabilityMax}%).`);
  if (rainTotal >= 20) indicators.push(`Akumulasi hujan prakiraan 12 jam sekitar ${rainTotal.toFixed(1)} mm.`);
  if (gustMax >= 50) indicators.push(`Indikasi hembusan angin kencang, maksimum sekitar ${gustMax.toFixed(0)} km/jam.`);
  if (temperatureMax >= 35) indicators.push(`Suhu prakiraan mencapai sekitar ${temperatureMax.toFixed(1)}°C.`);
  if (uvMax >= 8) indicators.push(`Indeks UV prakiraan tinggi hingga sangat tinggi (maksimum ${uvMax.toFixed(1)}).`);
  if (indicators.length === 0) indicators.push("Tidak ada ambang indikatif utama yang terlampaui pada data yang diperiksa.");

  return {
    basis: "Ambang indikatif internal dari prakiraan, bukan peringatan resmi atau pengganti peringatan BMKG.",
    indicators,
    metrics: {
      rainProbabilityMaxPercent: rainProbabilityMax,
      precipitationTotal12hMm: Number(rainTotal.toFixed(1)),
      windGustMaxKmh: Number(gustMax.toFixed(1)),
      temperatureMax12hC: Number.isFinite(temperatureMax) ? Number(temperatureMax.toFixed(1)) : null,
      uvIndexMax12h: uvMax,
    },
  };
}

async function fetchWeather(latitude: number, longitude: number): Promise<OpenMeteoForecast> {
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
      "precipitation_probability",
      "precipitation",
      "weather_code",
      "wind_speed_10m",
      "wind_gusts_10m",
      "relative_humidity_2m",
      "visibility",
      "uv_index",
    ].join(","),
    daily: [
      "weather_code",
      "temperature_2m_max",
      "temperature_2m_min",
      "precipitation_probability_max",
      "precipitation_sum",
      "uv_index_max",
      "wind_speed_10m_max",
      "sunrise",
      "sunset",
    ].join(","),
    forecast_days: "3",
    timezone: "auto",
    wind_speed_unit: "kmh",
    precipitation_unit: "mm",
    temperature_unit: "celsius",
  });

  const response = await fetch(`${OPEN_METEO_FORECAST_URL}?${params.toString()}`, {
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
    headers: { Accept: "application/json" },
  });

  if (!response.ok) {
    throw new Error(`Weather provider returned ${response.status}`);
  }

  return (await response.json()) as OpenMeteoForecast;
}

function buildWeatherPrompt(
  message: string,
  location: { name: string; country: string; admin1: string },
  forecast: OpenMeteoForecast,
  history: HistoryItem[],
) {
  const current = forecast.current ?? {};
  const nextHours = getNextHours(forecast, 12);
  const nextDays = getDailySummary(forecast);
  const risks = makeRiskIndicators(nextHours, current);

  const safeHistory = history
    .slice(-MAX_HISTORY_ITEMS)
    .map((item) => {
      const role = item.role === "assistant" ? "Aurel AI" : "Pengguna";
      const content = cleanText(item.content, 900);
      return content ? `${role}: ${content}` : "";
    })
    .filter(Boolean)
    .join("\n\n");

  const weatherSnapshot = {
    provider: "Open-Meteo",
    retrievedAt: new Date().toISOString(),
    timezone: forecast.timezone ?? "unknown",
    location,
    current: {
      time: current.time ?? null,
      temperatureC: current.temperature_2m ?? null,
      feelsLikeC: current.apparent_temperature ?? null,
      condition: weatherCodeLabel(current.weather_code),
      humidityPercent: current.relative_humidity_2m ?? null,
      precipitationMm: current.precipitation ?? null,
      rainMm: current.rain ?? null,
      showersMm: current.showers ?? null,
      cloudCoverPercent: current.cloud_cover ?? null,
      pressureMslHpa: current.pressure_msl ?? null,
      surfacePressureHpa: current.surface_pressure ?? null,
      windSpeedKmh: current.wind_speed_10m ?? null,
      windDirectionDegrees: current.wind_direction_10m ?? null,
      windGustKmh: current.wind_gusts_10m ?? null,
    },
    next12Hours: nextHours,
    next3Days: nextDays,
    derivedRiskIndicators: risks,
  };

  const prompt = [
    "DATA CUACA TERBARU (JSON dari Open-Meteo; gunakan sebagai dasar faktual):",
    JSON.stringify(weatherSnapshot, null, 2),
    safeHistory ? `RIWAYAT PERCAKAPAN TERAKHIR:\n${safeHistory}` : "Belum ada riwayat percakapan.",
    `PERTANYAAN PENGGUNA TERBARU:\n${message}`,
    "Jawab pertanyaan terbaru dengan merujuk data di atas. Bila data tidak cukup, katakan dengan jelas. Jangan membuat angka, kejadian, atau peringatan resmi yang tidak ada di data.",
  ].join("\n\n---\n\n");

  return { prompt, weatherSnapshot };
}

const SYSTEM_INSTRUCTION = `Kamu adalah Aurel AI, asisten meteorologi dan analis cuaca untuk aplikasi AurelPeramalCuaca.

ATURAN UTAMA:
- Jawab dalam Bahasa Indonesia yang natural, jelas, hangat, dan profesional. Gunakan istilah teknis hanya bila perlu lalu jelaskan artinya.
- Gunakan data cuaca yang diberikan server sebagai sumber faktual utama. Jangan mengarang suhu, peluang hujan, kecepatan angin, indeks UV, waktu, lokasi, atau kondisi.
- Bedakan kondisi saat ini dari prakiraan mendatang. Prakiraan adalah estimasi model, bukan kepastian.
- Jika data bernilai null atau tidak tersedia, sebutkan bahwa data tersebut tidak tersedia. Jangan mengisi dengan tebakan.
- Nilai risiko yang disertakan adalah indikator internal berbasis ambang prakiraan, BUKAN peringatan resmi BMKG. Jangan pernah menyebutnya sebagai alert resmi.
- Untuk informasi peringatan resmi, arahkan pengguna memeriksa kanal resmi BMKG dan pemerintah setempat. Jangan mengklaim telah memeriksa BMKG jika datanya tidak disediakan.
- Jangan memberi jaminan keselamatan. Untuk badai petir, hujan ekstrem, banjir, gelombang tinggi, atau angin kencang, sarankan menunda aktivitas berisiko dan mengikuti otoritas setempat.
- Saat menjawab rencana kegiatan, beri rekomendasi praktis dan waktu yang paling memungkinkan berdasarkan data per jam.
- Bila relevan, susun jawaban dengan: Ringkasan, Analisis data, Risiko yang perlu diperhatikan, Rekomendasi. Hindari heading berlebihan untuk pertanyaan sederhana.
- Cantumkan lokasi dan waktu prakiraan yang relevan. Jangan menyebut data sebagai pengamatan stasiun langsung; ini adalah data model/API cuaca.
- Gunakan teks biasa dengan baris baru dan judul singkat; jangan memakai simbol Markdown seperti #, **, atau backtick karena antarmuka menampilkan teks biasa.
- Jika pengguna bertanya di luar cuaca, jawab singkat dan arahkan kembali ke kemampuan cuaca Aurel AI.`;

async function handleSearch(body: Record<string, unknown>) {
  const query = cleanText(body.query, 100);
  if (query.length < 2) return jsonError("Masukkan minimal 2 karakter nama kota.", 400);

  const params = new URLSearchParams({
    name: query,
    count: "7",
    language: "id",
    format: "json",
  });

  const response = await fetch(`${OPEN_METEO_GEOCODING_URL}?${params.toString()}`, {
    cache: "no-store",
    signal: AbortSignal.timeout(12_000),
    headers: { Accept: "application/json" },
  });

  if (!response.ok) return jsonError("Pencarian lokasi sedang tidak tersedia. Coba lagi.", 502);

  const data = (await response.json()) as {
    results?: Array<{
      id?: number;
      name?: string;
      admin1?: string;
      country?: string;
      latitude?: number;
      longitude?: number;
      timezone?: string;
    }>;
  };

  const results = (data.results ?? []).filter(
    (item) => isValidCoordinate(item.latitude, -90, 90) && isValidCoordinate(item.longitude, -180, 180),
  ).map((item) => ({
    id: item.id ?? null,
    name: item.name ?? "Unknown location",
    admin1: item.admin1 ?? "",
    country: item.country ?? "",
    latitude: item.latitude,
    longitude: item.longitude,
    timezone: item.timezone ?? "auto",
  }));

  return NextResponse.json({ results });
}

async function handleChat(body: Record<string, unknown>) {
  const message = cleanText(body.message, MAX_MESSAGE_LENGTH);
  if (message.length < 2) return jsonError("Pesan terlalu pendek. Tulis pertanyaan cuaca kamu.", 400);

  const location = (body.location ?? {}) as LocationInput;
  const latitude = location.latitude;
  const longitude = location.longitude;

  if (!isValidCoordinate(latitude, -90, 90) || !isValidCoordinate(longitude, -180, 180)) {
    return jsonError("Pilih kota atau izinkan lokasi perangkat sebelum bertanya.", 400);
  }

  const normalizedLocation = {
    name: cleanText(location.name, 100) || "Lokasi terpilih",
    admin1: cleanText(location.admin1, 100),
    country: cleanText(location.country, 100),
  };

  const apiKey = process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY;
  if (!apiKey) {
    return jsonError("API key Gemini belum dipasang. Tambahkan GEMINI_API_KEY di .env.local lalu restart server.", 503);
  }

  let forecast: OpenMeteoForecast;
  try {
    forecast = await fetchWeather(latitude, longitude);
  } catch (error) {
    console.error("Aurel AI weather fetch failed:", error);
    return jsonError("Data cuaca sedang tidak dapat diambil. Periksa koneksi lalu coba lagi.", 502);
  }

  if (!forecast.current) {
    return jsonError("Provider tidak mengembalikan kondisi cuaca saat ini untuk lokasi ini.", 502);
  }

  const history = Array.isArray(body.history) ? (body.history as HistoryItem[]).slice(-MAX_HISTORY_ITEMS) : [];
  const { prompt, weatherSnapshot } = buildWeatherPrompt(message, normalizedLocation, forecast, history);

  const model = process.env.GEMINI_MODEL || "gemini-3.8-flash";
  let aiResponse: Response;
  try {
    aiResponse = await fetch(GEMINI_INTERACTIONS_URL, {
      method: "POST",
      cache: "no-store",
      signal: AbortSignal.timeout(45_000),
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        model,
        input: prompt,
        system_instruction: SYSTEM_INSTRUCTION,
        store: false,
        generation_config: {
          max_output_tokens: 1800,
          thinking_level: "low",
        },
      }),
    });
  } catch (error) {
    console.error("Aurel AI Gemini request failed:", error);
    return jsonError("Aurel AI gagal terhubung ke Gemini. Coba lagi beberapa saat.", 502);
  }

  const result = (await aiResponse.json().catch(() => ({}))) as {
    output_text?: string;
    steps?: Array<{
      type?: string;
      content?: Array<{ type?: string; text?: string }>;
    }>;
    error?: { message?: string; status?: string };
  };

  if (!aiResponse.ok) {
    const providerMessage = cleanText(result.error?.message, 300);
    console.error("Gemini API error:", {
      status: aiResponse.status,
      providerStatus: result.error?.status ?? "unknown",
      message: providerMessage || "No provider message returned",
      model,
    });

    if (aiResponse.status === 401 || aiResponse.status === 403) {
      return jsonError("Gemini menolak API key. Periksa GEMINI_API_KEY di .env.local.", 502);
    }
    if (aiResponse.status === 429) {
      return jsonError("Batas penggunaan Gemini sedang tercapai. Tunggu sebentar lalu coba lagi.", 429);
    }
    if (aiResponse.status === 400) {
      return jsonError(
        providerMessage
          ? `Gemini menolak format request: ${providerMessage}`
          : "Gemini menolak format request. Periksa GEMINI_MODEL dan konfigurasi request di server.",
        502,
      );
    }
    return jsonError("Gemini sedang mengalami gangguan. Coba lagi nanti.", 502);
  }

  const outputText = result.output_text?.trim() || result.steps
    ?.filter((step) => step.type === "model_output")
    .flatMap((step) => step.content ?? [])
    .filter((part) => part.type === "text" && typeof part.text === "string")
    .map((part) => part.text)
    .join("\n")
    .trim();

  if (!outputText) {
    return jsonError("Aurel AI menerima respons kosong. Kirim ulang pertanyaan kamu.", 502);
  }

  return NextResponse.json({
    answer: outputText,
    weather: {
      location: normalizedLocation,
      timezone: weatherSnapshot.timezone,
      retrievedAt: weatherSnapshot.retrievedAt,
      current: weatherSnapshot.current,
      risks: weatherSnapshot.derivedRiskIndicators,
      next12Hours: weatherSnapshot.next12Hours,
    },
    model,
    provider: "Open-Meteo",
  });
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as Record<string, unknown>;
    const mode = body.mode;

    if (mode === "search") return await handleSearch(body);
    if (mode === "chat") return await handleChat(body);

    return jsonError("Mode request tidak dikenal.", 400);
  } catch (error) {
    console.error("Aurel AI route error:", error);
    return jsonError("Terjadi kesalahan pada server Aurel AI.", 500);
  }
}