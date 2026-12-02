"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";

import Link from "next/link";

import {
  Activity,
  Check,
  ChevronRight,
  Clock,
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  CloudSun,
  Droplets,
  Eye,
  Gauge,
  Heart,
  LoaderCircle,
  MapPin,
  Moon,
  RefreshCw,
  Search,
  Star,
  Sun,
  Sunrise,
  Sunset,
  Thermometer,
  Wind,
  X,
} from "lucide-react";

import {
  ResponsiveContainer,
  AreaChart,
  Area,
  ComposedChart,
  Bar,
  Line,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  LineChart,
} from "recharts";

import {
  getWeatherCondition,
  getWindDirection,
} from "../../lib/weather/codes";

import "./weather-dashboard.css";

// =====================================================
// 1. TYPES
// =====================================================

type Place = {
  id: number;
  name: string;
  latitude: number;
  longitude: number;
  country: string;
  country_code?: string;
  admin1?: string;
  admin2?: string;
  timezone?: string;
};

type CurrentWeather = {
  time: string;
  temperature_2m: number;
  relative_humidity_2m: number;
  apparent_temperature: number;
  is_day: number;
  precipitation: number;
  rain: number;
  weather_code: number;
  cloud_cover: number;
  pressure_msl: number;
  surface_pressure: number;
  wind_speed_10m: number;
  wind_direction_10m: number;
  wind_gusts_10m: number;
};

type HourlyWeather = {
  time: string[];
  temperature_2m: number[];
  relative_humidity_2m: number[];
  apparent_temperature: number[];
  precipitation_probability: number[];
  precipitation: number[];
  rain: number[];
  weather_code: number[];
  cloud_cover: number[];
  pressure_msl: number[];
  visibility: number[];
  uv_index: number[];
  wind_speed_10m: number[];
  wind_direction_10m: number[];
  wind_gusts_10m: number[];
};

type DailyWeather = {
  time: string[];
  weather_code: number[];
  temperature_2m_max: number[];
  temperature_2m_min: number[];
  apparent_temperature_max: number[];
  apparent_temperature_min: number[];
  sunrise: string[];
  sunset: string[];
  uv_index_max: number[];
  precipitation_sum: number[];
  rain_sum: number[];
  precipitation_probability_max: number[];
  wind_speed_10m_max: number[];
  wind_gusts_10m_max: number[];
  wind_direction_10m_dominant: number[];
};

type WeatherData = {
  latitude: number;
  longitude: number;
  elevation: number;
  timezone: string;
  timezoneAbbreviation: string;
  utcOffsetSeconds: number;
  current: CurrentWeather;
  hourly: HourlyWeather;
  daily: DailyWeather;
  source: string;
  updatedAt: string;
};

type HourlyPoint = {
  time: string;
  label: string;
  temperature: number | null;
  apparent: number | null;
  humidity: number | null;
  precipitation: number | null;
  probability: number | null;
  wind: number | null;
  gust: number | null;
  pressure: number | null;
  visibility: number | null;
  uv: number | null;
  code: number;
};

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

type BmkgSlot = {
  localDatetime: string | null;
  utcDatetime: string | null;
  temperature: number | null;
  humidity: number | null;
  weatherCode: number | null;
  weatherDescription: string;
  weatherDescriptionEn: string | null;
  windSpeed: number | null;
  windDirection: string | null;
  windDirectionDegrees: number | null;
  cloudCover: number | null;
  precipitation: number | null;
  visibility: number | null;
  visibilityText: string | null;
};

type BmkgForecast = {
  adm4: string;
  location: Record<string, unknown>;
  forecast: BmkgSlot[];
  analysisDate: string | null;
};

// =====================================================
// 2. CONFIGURATION
// =====================================================

const DEFAULT_PLACE: Place = {
  id: 1625822,
  name: "Kota Surabaya",
  latitude: -7.24917,
  longitude: 112.75083,
  country: "Indonesia",
  country_code: "ID",
  admin1: "Jawa Timur",
  admin2: "Kota Surabaya",
  timezone: "Asia/Jakarta",
};

const SELECTED_KEY = "aurel_weather_selected_v1";
const FAVORITES_KEY = "aurel_weather_favorites_v1";

const AUTO_REFRESH_MS = 15 * 60 * 1000;
const BMKG_REFRESH_MS = 6 * 60 * 60 * 1000;

// =====================================================
// 3. UTILITY FUNCTIONS
// =====================================================

function safeNumber(value: number | null | undefined) {
  return typeof value === "number" && Number.isFinite(value)
    ? value
    : null;
}

function displayNumber(
  value: number | null | undefined,
  decimals = 0
) {
  const number = safeNumber(value);

  return number === null ? "—" : number.toFixed(decimals);
}

function uvCategory(value: number) {
  if (value < 3) {
    return { label: "Rendah", color: "uv-low" };
  }

  if (value < 6) {
    return { label: "Sedang", color: "uv-moderate" };
  }

  if (value < 8) {
    return { label: "Tinggi", color: "uv-high" };
  }

  if (value < 11) {
    return { label: "Sangat tinggi", color: "uv-very-high" };
  }

  return { label: "Ekstrem", color: "uv-extreme" };
}

function formatHour(value: string) {
  return value.slice(11, 16);
}

function formatDay(value: string) {
  const date = new Date(`${value}T00:00:00Z`);

  return new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(date);
}

function formatClock(value?: string | null) {
  if (!value) return "—";

  return value.slice(11, 16);
}

function formatLastUpdated(value: string | null) {
  if (!value) return "Belum diperbarui";

  return new Intl.DateTimeFormat("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    day: "numeric",
    month: "short",
  }).format(new Date(value));
}

function getNextHourIndex(times: string[], currentTime: string) {
  const index = times.findIndex((time) => time >= currentTime);

  return index >= 0 ? index : Math.max(0, times.length - 1);
}

function getCurrentHourIndex(times: string[], currentTime: string) {
  let result = 0;

  for (let i = 0; i < times.length; i++) {
    if (times[i] > currentTime) break;
    result = i;
  }

  return result;
}

function getDistanceKm(
  latitude1: number,
  longitude1: number,
  latitude2: number,
  longitude2: number
) {
  const radians = (degrees: number) => degrees * Math.PI / 180;

  const dLat = radians(latitude2 - latitude1);
  const dLon = radians(longitude2 - longitude1);

  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(radians(latitude1)) *
      Math.cos(radians(latitude2)) *
      Math.sin(dLon / 2) ** 2;

  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// =====================================================
// 4. WEATHER ICONS
// =====================================================

function WeatherIcon({
  code,
  size = 28,
  isDay = true,
}: {
  code: number | null | undefined;
  size?: number;
  isDay?: boolean;
}) {
  const category = getWeatherCondition(code).category;

  const props = {
    size,
    strokeWidth: 1.65,
  };

  switch (category) {
    case "clear":
      return isDay ? <Sun {...props} /> : <Moon {...props} />;

    case "fog":
      return <CloudFog {...props} />;

    case "rain":
      return code === 51 || code === 53 || code === 55
        ? <CloudDrizzle {...props} />
        : <CloudRain {...props} />;

    case "snow":
      return <CloudSnow {...props} />;

    case "storm":
      return <CloudLightning {...props} />;

    case "cloudy":
      return code === 3
        ? <Cloud {...props} />
        : <CloudSun {...props} />;

    default:
      return <Cloud {...props} />;
  }
}

function BmkgWeatherIcon({
  description,
  size = 25,
}: {
  description: string;
  size?: number;
}) {
  const value = description.toLowerCase();

  if (/petir|badai|thunder/.test(value)) {
    return <CloudLightning size={size} />;
  }

  if (/hujan|gerimis|rain|drizzle/.test(value)) {
    return <CloudRain size={size} />;
  }

  if (/kabut|fog/.test(value)) {
    return <CloudFog size={size} />;
  }

  if (/cerah|clear/.test(value)) {
    return <Sun size={size} />;
  }

  if (/berawan|awan|cloud/.test(value)) {
    return <CloudSun size={size} />;
  }

  return <Cloud size={size} />;
}

// =====================================================
// 5. MAIN WEATHER DASHBOARD
// =====================================================

export default function WeatherDashboard() {
  // LOCATION

  const [place, setPlace] = useState<Place>(DEFAULT_PLACE);
  const [hydrated, setHydrated] = useState(false);

  // WEATHER

  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [weatherError, setWeatherError] = useState("");
  const [lastFetched, setLastFetched] = useState<string | null>(null);

  // SEARCH

  const [searchValue, setSearchValue] = useState("");
  const [searchResults, setSearchResults] = useState<Place[]>([]);
  const [searching, setSearching] = useState(false);

  // FAVORITES

  const [favorites, setFavorites] = useState<Place[]>([]);

  // HOURLY

  const [hourWindow, setHourWindow] = useState(24);

  // BMKG

  const [bmkgQuery, setBmkgQuery] = useState("");
  const [bmkgResults, setBmkgResults] = useState<BmkgLocation[]>([]);
  const [bmkgLocation, setBmkgLocation] = useState<BmkgLocation | null>(null);
  const [bmkgForecast, setBmkgForecast] = useState<BmkgForecast | null>(null);

  const [bmkgStatus, setBmkgStatus] = useState<
    "idle" | "loading" | "ready" | "unavailable" | "error"
  >("idle");

  const [bmkgMessage, setBmkgMessage] = useState("");
  const [bmkgSearching, setBmkgSearching] = useState(false);

  // REQUEST MANAGEMENT

  const requestId = useRef(0);
  const bmkgRequestId = useRef(0);

  // ===================================================
// 6. RESTORE LOCATION AND FAVORITES
// ===================================================

useEffect(() => {
  let cancelled = false;

  const timeoutId = window.setTimeout(() => {
    if (cancelled) return;

    try {
      const savedPlace = localStorage.getItem(SELECTED_KEY);
      const savedFavorites = localStorage.getItem(FAVORITES_KEY);

      if (savedPlace) {
        const parsed = JSON.parse(savedPlace) as Place;

        if (
          Number.isFinite(parsed.latitude) &&
          Number.isFinite(parsed.longitude) &&
          typeof parsed.name === "string"
        ) {
          setPlace(parsed);
        }
      }

      if (savedFavorites) {
        const parsed = JSON.parse(savedFavorites);

        if (Array.isArray(parsed)) {
          const valid = parsed.filter(
            (item: Place) =>
              typeof item.name === "string" &&
              Number.isFinite(item.latitude) &&
              Number.isFinite(item.longitude)
          );

          setFavorites(valid.slice(0, 12));
        }
      }
    } catch (error) {
      console.warn("Location storage:", error);
    } finally {
      if (!cancelled) {
        setHydrated(true);
      }
    }
  }, 0);

  return () => {
    cancelled = true;
    window.clearTimeout(timeoutId);
  };
}, []);

  // ===================================================
  // 7. GLOBAL WEATHER FETCH
  // ===================================================

  // ===================================================
// 7. GLOBAL WEATHER FETCH
// ===================================================

const loadForecast = useCallback(
  async (force = false) => {
    const id = ++requestId.current;

    try {
      const params = new URLSearchParams({
        latitude: String(place.latitude),
        longitude: String(place.longitude),
      });

      if (force) {
        params.set("refresh", "1");
      }

      const response = await fetch(
        `/api/weather/forecast?${params}`,
        {
          cache: "no-store",
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.error ?? "Cuaca gagal dimuat."
        );
      }

      if (id !== requestId.current) return;

      if (
        !data.current ||
        !data.hourly?.time?.length ||
        !data.daily?.time?.length
      ) {
        throw new Error(
          "Format data prakiraan tidak lengkap."
        );
      }

      setWeatherError("");
      setWeather(data as WeatherData);
      setLastFetched(new Date().toISOString());

    } catch (error) {
      if (id === requestId.current) {
        console.error("Weather fetch:", error);

        setWeatherError(
          error instanceof Error
            ? error.message
            : "Terjadi kesalahan saat mengambil data cuaca."
        );
      }
    } finally {
      if (id === requestId.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  },
  [place]
);

  // AUTO REFRESH EVERY 15 MINUTES

  useEffect(() => {
    if (!hydrated) return;

    void loadForecast(false);

    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void loadForecast(false);
      }
    }, AUTO_REFRESH_MS);

    function handleVisibility() {
      if (document.visibilityState === "visible") {
        void loadForecast(false);
      }
    }

    document.addEventListener(
      "visibilitychange",
      handleVisibility
    );

    return () => {
      window.clearInterval(interval);

      document.removeEventListener(
        "visibilitychange",
        handleVisibility
      );

      requestId.current += 1;
    };
  }, [hydrated, loadForecast]);

  // ===================================================
  // 8. GLOBAL LOCATION SEARCH
  // ===================================================

  async function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const query = searchValue.trim();

    if (query.length < 2) {
      setWeatherError("Masukkan minimal dua karakter lokasi.");
      return;
    }

    setSearching(true);
    setSearchResults([]);
    setWeatherError("");

    try {
      const response = await fetch(
        `/api/weather/geocode?q=${encodeURIComponent(query)}`
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error ?? "Pencarian lokasi gagal.");
      }

      const locations = (data.results ?? []).map(
        (item: Record<string, unknown>): Place => ({
          id: Number(item.id),
          name: String(item.name ?? ""),
          latitude: Number(item.latitude),
          longitude: Number(item.longitude),
          country: String(item.country ?? ""),
          country_code: String(item.country_code ?? ""),
          admin1: String(item.admin1 ?? ""),
          admin2: String(item.admin2 ?? ""),
          timezone: String(item.timezone ?? ""),
        })
      );

      setSearchResults(locations);

      if (locations.length === 0) {
        setWeatherError("Lokasi tidak ditemukan.");
      }
    } catch (error) {
      setWeatherError(
        error instanceof Error
          ? error.message
          : "Pencarian lokasi gagal."
      );
    } finally {
      setSearching(false);
    }
  }

  // ===================================================
  // 9. LOCATION SELECTION AND PERSISTENCE
  // ===================================================

  function choosePlace(nextPlace: Place) {
    setPlace(nextPlace);

    setSearchValue("");
    setSearchResults([]);
    setWeatherError("");
    setHourWindow(24);



    setWeather(null);
    setLoading(true);

    try {
      localStorage.setItem(
        SELECTED_KEY,
        JSON.stringify(nextPlace)
      );
    } catch (error) {
      console.warn("Cannot save selected location:", error);
    }
  }

  function toggleFavorite() {
    const exists = favorites.some(
      (item) => item.id === place.id
    );

    const updated = exists
      ? favorites.filter((item) => item.id !== place.id)
      : [place, ...favorites].slice(0, 12);

    setFavorites(updated);

    try {
      localStorage.setItem(
        FAVORITES_KEY,
        JSON.stringify(updated)
      );
    } catch (error) {
      console.warn("Cannot save favorites:", error);
    }
  }

  function removeFavorite(
    event: React.MouseEvent<SVGSVGElement>,
    id: number
  ) {
    event.stopPropagation();

    const updated = favorites.filter(
      (item) => item.id !== id
    );

    setFavorites(updated);

    try {
      localStorage.setItem(
        FAVORITES_KEY,
        JSON.stringify(updated)
      );
    } catch (error) {
      console.warn("Cannot remove favorite:", error);
    }
  }

  const isFavorite = favorites.some(
    (item) => item.id === place.id
  );

  // ===================================================
  // 10. HOURLY FORECAST DATA
  // ===================================================

  // ===================================================
// 10. HOURLY FORECAST DATA
// ===================================================

const hourlyTimes = weather?.hourly.time;
const currentWeatherTime = weather?.current.time;

const hourlyStart = useMemo(() => {
  if (!hourlyTimes || !currentWeatherTime) return 0;

  return getNextHourIndex(
    hourlyTimes,
    currentWeatherTime
  );
}, [hourlyTimes, currentWeatherTime]);

const currentHourlyIndex = useMemo(() => {
  if (!hourlyTimes || !currentWeatherTime) return 0;

  return getCurrentHourIndex(
    hourlyTimes,
    currentWeatherTime
  );
}, [hourlyTimes, currentWeatherTime]);

  const hourlyData = useMemo<HourlyPoint[]>(() => {
    if (!weather) return [];

    const h = weather.hourly;

    const rows: Array<HourlyPoint | null> = Array.from(
      { length: hourWindow },
      (_, offset) => {
        const i = hourlyStart + offset;

        if (i >= h.time.length) return null;

        return {
          time: h.time[i],
          label: formatHour(h.time[i]),
          temperature: safeNumber(h.temperature_2m[i]),
          apparent: safeNumber(h.apparent_temperature[i]),
          humidity: safeNumber(h.relative_humidity_2m[i]),
          precipitation: safeNumber(h.precipitation[i]),
          probability: safeNumber(h.precipitation_probability[i]),
          wind: safeNumber(h.wind_speed_10m[i]),
          gust: safeNumber(h.wind_gusts_10m[i]),
          pressure: safeNumber(h.pressure_msl[i]),
          visibility: safeNumber(h.visibility[i]),
          uv: safeNumber(h.uv_index[i]),
          code: h.weather_code[i],
        };
      }
    );

    return rows.filter(
      (item): item is HourlyPoint => item !== null
    );
  }, [weather, hourlyStart, hourWindow]);

  const chartData = useMemo(
    () => hourlyData.slice(0, 48),
    [hourlyData]
  );

  // CURRENT DETAILS

  const currentVisibility = weather
    ? safeNumber(
        weather.hourly.visibility[currentHourlyIndex]
      )
    : null;

  const currentUv = weather
    ? safeNumber(
        weather.hourly.uv_index[currentHourlyIndex]
      )
    : null;

  const currentProbability = weather
    ? safeNumber(
        weather.hourly.precipitation_probability[currentHourlyIndex]
      )
    : null;

  const uvRisk =
    currentUv === null ? null : uvCategory(currentUv);

  const currentCondition = weather
    ? getWeatherCondition(weather.current.weather_code)
    : null;

  // ===================================================
  // 11. BMKG FORECAST
  // ===================================================

  const loadBmkgForecast = useCallback(
    async (location: BmkgLocation) => {
      const id = ++bmkgRequestId.current;

      setBmkgStatus("loading");
      setBmkgMessage("");
      setBmkgLocation(location);
      setBmkgForecast(null);
      setBmkgResults([]);

      try {
        const response = await fetch(
          `/api/weather/bmkg?adm4=${encodeURIComponent(location.adm4)}`
        );

        const data = await response.json();

        if (!response.ok) {
          throw new Error(
            data.error ?? "Prakiraan BMKG gagal dimuat."
          );
        }

        if (id !== bmkgRequestId.current) return;

        if (
          data.adm4 !== location.adm4 ||
          !Array.isArray(data.forecast)
        ) {
          throw new Error("Data atau kode wilayah BMKG tidak cocok.");
        }

        setBmkgForecast(data as BmkgForecast);
        setBmkgStatus("ready");
      } catch (error) {
        if (id === bmkgRequestId.current) {
          console.error("BMKG forecast:", error);

          setBmkgStatus("error");

          setBmkgMessage(
            error instanceof Error
              ? error.message
              : "Prakiraan BMKG tidak tersedia."
          );
        }
      }
    },
    []
  );

  // FIND NEAREST BMKG ADMINISTRATIVE LOCATION

  const findNearbyBmkg = useCallback(async () => {
    if (place.country_code !== "ID") {
      setBmkgStatus("unavailable");

      setBmkgMessage(
        "Prakiraan BMKG hanya tersedia untuk wilayah Indonesia."
      );

      setBmkgLocation(null);
      setBmkgForecast(null);

      return;
    }

    setBmkgStatus("loading");
    setBmkgMessage("");

    try {
      const params = new URLSearchParams({
        lat: String(place.latitude),
        lon: String(place.longitude),
      });

      const response = await fetch(
        `/api/weather/bmkg/locations?${params}`
      );

      const data = await response.json();

      if (!response.ok || !Array.isArray(data.results)) {
        throw new Error(
          data.error ?? "Wilayah BMKG belum ditemukan."
        );
      }

      const candidates = (data.results as BmkgLocation[])
        .filter(
          (item) =>
            item.adm4 &&
            item.lat !== null &&
            item.lon !== null &&
            Number.isFinite(item.lat) &&
            Number.isFinite(item.lon)
        )
        .map((item) => ({
          item,
          distance: getDistanceKm(
            place.latitude,
            place.longitude,
            item.lat!,
            item.lon!
          ),
        }))
        .sort((a, b) => a.distance - b.distance);

      const nearest = candidates[0];

      // Reject distant matches rather than presenting
      // a forecast from the wrong administrative region.

      if (!nearest || nearest.distance > 75) {
        throw new Error(
          "Tidak ditemukan wilayah BMKG yang cukup dekat dengan lokasi ini."
        );
      }

      await loadBmkgForecast(nearest.item);
    } catch (error) {
      console.warn("BMKG location lookup:", error);

      setBmkgStatus("unavailable");
      setBmkgLocation(null);
      setBmkgForecast(null);

      setBmkgMessage(
        "Wilayah BMKG belum ditemukan otomatis. Silakan cari desa atau kelurahan secara manual."
      );
    }
  }, [place, loadBmkgForecast]);

  // AUTO-REFRESH BMKG

useEffect(() => {
  if (!hydrated) return;

  const initialTimeout = window.setTimeout(() => {
    void findNearbyBmkg();
  }, 0);

  const interval = window.setInterval(() => {
    if (document.visibilityState === "visible") {
      void findNearbyBmkg();
    }
  }, BMKG_REFRESH_MS);

  return () => {
    window.clearTimeout(initialTimeout);
    window.clearInterval(interval);

    bmkgRequestId.current += 1;
  };
}, [hydrated, findNearbyBmkg]);

  // MANUAL BMKG SEARCH

  async function searchBmkg(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const query = bmkgQuery.trim();

    if (query.length < 2) {
      setBmkgMessage("Masukkan minimal dua karakter nama wilayah.");
      return;
    }

    setBmkgSearching(true);
    setBmkgMessage("");
    setBmkgResults([]);

    try {
      const response = await fetch(
        `/api/weather/bmkg/locations?q=${encodeURIComponent(query)}`
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.error ?? "Pencarian BMKG gagal."
        );
      }

      setBmkgResults(data.results ?? []);

      if (!data.results?.length) {
        setBmkgMessage("Wilayah BMKG tidak ditemukan.");
      }
    } catch (error) {
      setBmkgMessage(
        error instanceof Error
          ? error.message
          : "Pencarian wilayah BMKG gagal."
      );
    } finally {
      setBmkgSearching(false);
    }
  }

  // ===================================================
  // 12. DERIVED WEATHER DATA
  // ===================================================

  const today = weather?.daily;

  const todaySunrise = today?.sunrise[0];
  const todaySunset = today?.sunset[0];

  // ===================================================
  // 13. RENDER
  // ===================================================

  return (
    <div className="weather-app">

      {/* HEADER */}

      <header className="weather-header">

        <Link href="/" className="weather-brand">
          <span className="weather-brand-icon">
            <CloudSun size={26}/>
          </span>

          <span className="weather-brand-text">
            <strong>
              Aurel<span>Peramal</span>Cuaca
            </strong>

            <small>WEATHER INTELLIGENCE</small>
          </span>
        </Link>

        <nav className="weather-nav">
          <a href="#current">Cuaca</a>
          <a href="#hourly">Per Jam</a>
          <a href="#forecast">7 Hari</a>
          <a href="#charts">Analisis</a>
          <a href="#bmkg">BMKG</a>

          <Link href="/radar">
            Weather Radar <ChevronRight size={14}/>
          </Link>
        </nav>

        <button
          className="weather-refresh"
          onClick={() => {
  setRefreshing(true);
  void loadForecast(true);
}}
          disabled={refreshing}
          aria-label="Perbarui data cuaca"
        >
          <RefreshCw
            size={18}
            className={refreshing ? "spin" : ""}
          />

          <span>
            {refreshing ? "Memperbarui..." : "Refresh"}
          </span>
        </button>
      </header>

      <main className="weather-main">

        {/* INTRODUCTION */}

        <section className="weather-intro">
          <div>
            <div className="weather-eyebrow">
              <span/>
              PERSONAL WEATHER INTELLIGENCE
            </div>

            <h1>
              Cuaca hari ini,
              <span> lebih mudah dipahami.</span>
            </h1>

            <p>
              Pantau kondisi atmosfer, jelajahi prakiraan,
              dan rencanakan aktivitas dengan informasi cuaca.
            </p>
          </div>

          <div className="data-update">
            <span className="update-dot"/>

            <div>
              <strong>
                {refreshing ? "Memperbarui data..." : "Weather data"}
              </strong>

              <small>
                Terakhir diperbarui {formatLastUpdated(lastFetched)}
              </small>
            </div>
          </div>
        </section>

        {/* LOCATION SEARCH */}

        <section className="search-location-section">

          <form
            className="location-search"
            onSubmit={handleSearch}
          >
            {searching ? (
              <LoaderCircle className="spin" size={19}/>
            ) : (
              <Search size={19}/>
            )}

            <input
              value={searchValue}
              onChange={(event) => {
                setSearchValue(event.target.value);
                setSearchResults([]);
              }}
              placeholder="Cari kota di seluruh dunia..."
              aria-label="Cari kota"
            />

            <button type="submit" disabled={searching}>
              Cari lokasi
            </button>
          </form>

          <button
            className="favorite-current"
            onClick={toggleFavorite}
            aria-label="Simpan kota favorit"
          >
            <Star
              size={17}
              fill={isFavorite ? "currentColor" : "none"}
            />

            {isFavorite ? "Tersimpan" : "Simpan favorit"}
          </button>

          {searchResults.length > 0 && (
            <div className="location-dropdown">

              {searchResults.map((item) => (
                <button
                  key={item.id}
                  onClick={() => choosePlace(item)}
                  className="location-result"
                >
                  <MapPin size={17}/>

                  <span>
                    <strong>{item.name}</strong>

                    <small>
                      {[
                        item.admin2,
                        item.admin1,
                        item.country,
                      ].filter(Boolean).join(", ")}
                    </small>
                  </span>

                  <ChevronRight size={16}/>
                </button>
              ))}

            </div>
          )}
        </section>

        {/* FAVORITE LOCATIONS */}

        {favorites.length > 0 && (
          <section className="favorites-strip">

            <div className="favorites-label">
              <Heart size={15}/>
              Kota favorit
            </div>

            {favorites.map((favorite) => (
              <button
                key={favorite.id}
                className={
                  place.id === favorite.id
                    ? "favorite-chip active"
                    : "favorite-chip"
                }
                onClick={() => choosePlace(favorite)}
              >
                {favorite.name}

                <X
                  size={12}
                  onClick={(event) =>
                    removeFavorite(event, favorite.id)
                  }
                />
              </button>
            ))}

          </section>
        )}

        {/* ERROR MESSAGE */}

        {weatherError && (
          <div className="weather-error" role="alert">
            <Activity size={18}/>
            {weatherError}
          </div>
        )}

        {/* ============================================= */}
        {/* CURRENT WEATHER */}
        {/* ============================================= */}

        <section id="current" className="current-weather-grid">

          <article className="current-weather-hero">

            <div className="current-weather-background"/>

            <div className="current-weather-content">

              <div className="current-weather-location">

                <span>
                  <MapPin size={15}/>
                  {place.name}
                </span>

                <span className="current-data-label">
                  MODEL CUACA
                </span>

              </div>

              <div className="current-weather-main">

                {loading && !weather ? (
                  <div className="weather-loading">
                    <LoaderCircle size={30} className="spin"/>
                    <span>Memuat cuaca...</span>
                  </div>
                ) : weather ? (
                  <>
                    <div className="current-temperature">
                      <strong>
                        {Math.round(weather.current.temperature_2m)}
                      </strong>

                      <sup>°C</sup>
                    </div>

                    <div className="current-condition">

                      <WeatherIcon
                        code={weather.current.weather_code}
                        size={62}
                        isDay={weather.current.is_day === 1}
                      />

                      <div>
                        <strong>{currentCondition?.label}</strong>

                        <span>
                          Terasa seperti{" "}
                          {weather.current.apparent_temperature.toFixed(1)}°C
                        </span>
                      </div>

                    </div>
                  </>
                ) : (
                  <div className="weather-loading">
                    Data cuaca belum tersedia.
                  </div>
                )}

              </div>

              {weather && (
                <div className="current-weather-bottom">

                  <span>
                    <Sun size={16}/>
                    Maks {Math.round(today?.temperature_2m_max[0] ?? 0)}°C
                  </span>

                  <span>
                    <Moon size={16}/>
                    Min {Math.round(today?.temperature_2m_min[0] ?? 0)}°C
                  </span>

                  <span>
                    <Droplets size={16}/>
                    {weather.current.relative_humidity_2m}% lembap
                  </span>

                </div>
              )}

            </div>

            <div className="weather-hero-decoration" aria-hidden="true">

              <div className="weather-sun-glow"/>
              <div className="weather-orb"/>

              {weather && (
                <WeatherIcon
                  code={weather.current.weather_code}
                  size={132}
                  isDay={weather.current.is_day === 1}
                />
              )}

              <span className="decoration-star star-a">✦</span>
              <span className="decoration-star star-b">✧</span>

            </div>

          </article>

          {/* LIVE WEATHER METRICS */}

          <div className="current-metric-grid">

            {weather ? (
              <>
                <MetricCard
                  icon={<Droplets/>}
                  label="Kelembapan"
                  value={`${weather.current.relative_humidity_2m}%`}
                  detail="Relative humidity"
                  tone="blue"
                />

                <MetricCard
                  icon={<Wind/>}
                  label="Kecepatan angin"
                  value={`${weather.current.wind_speed_10m.toFixed(1)} km/j`}
                  detail={getWindDirection(
                    weather.current.wind_direction_10m
                  )}
                  tone="purple"
                />

                <MetricCard
                  icon={<Gauge/>}
                  label="Tekanan atmosfer"
                  value={`${weather.current.pressure_msl.toFixed(0)} hPa`}
                  detail="Sea-level pressure"
                  tone="pink"
                />

                <MetricCard
                  icon={<CloudRain/>}
                  label="Curah hujan"
                  value={`${weather.current.precipitation.toFixed(1)} mm`}
                  detail="Current interval"
                  tone="green"
                />
              </>
            ) : (
              <div className="metric-loading">
                {loading ? (
                  <>
                    <LoaderCircle className="spin"/>
                    Menyiapkan data...
                  </>
                ) : (
                  "Data cuaca belum tersedia."
                )}
              </div>
            )}

          </div>

        </section>

        <div className="weather-source-note">
          <Activity size={14}/>

          Kondisi terkini dan prakiraan berdasarkan model meteorologi
          Open-Meteo, bukan klaim observasi langsung stasiun cuaca.
        </div>

        {/* ============================================= */}
        {/* WEATHER DETAILS */}
        {/* ============================================= */}

        <section className="weather-section" id="details">

          <SectionHeading
            eyebrow="ENVIRONMENTAL CONDITIONS"
            title="Detail cuaca"
            description="Informasi atmosfer yang memengaruhi kondisi lingkungan."
          />

          {weather && (
            <div className="details-grid">

              <DetailCard
                icon={<Sunrise/>}
                label="Matahari terbit"
                value={formatClock(todaySunrise)}
                detail="Sunrise"
              />

              <DetailCard
                icon={<Sunset/>}
                label="Matahari terbenam"
                value={formatClock(todaySunset)}
                detail="Sunset"
              />

              <DetailCard
                icon={<Sun/>}
                label="Indeks UV"
                value={currentUv === null ? "—" : currentUv.toFixed(1)}
                detail={uvRisk?.label ?? "Tidak tersedia"}
                className={uvRisk?.color ?? ""}
              />

              <DetailCard
                icon={<Eye/>}
                label="Jarak pandang"
                value={
                  currentVisibility === null
                    ? "—"
                    : `${(currentVisibility / 1000).toFixed(1)} km`
                }
                detail="Visibility"
              />

              <DetailCard
                icon={<Droplets/>}
                label="Probabilitas hujan"
                value={
                  currentProbability === null
                    ? "—"
                    : `${currentProbability}%`
                }
                detail="Rain probability"
              />

              <DetailCard
                icon={<Wind/>}
                label="Wind gusts"
                value={`${weather.current.wind_gusts_10m.toFixed(1)} km/j`}
                detail="Current maximum gust"
              />

            </div>
          )}

        </section>

        {/* ============================================= */}
        {/* HOURLY FORECAST */}
        {/* ============================================= */}

        <section className="weather-section" id="hourly">

          <SectionHeading
            eyebrow="SHORT-TERM WEATHER"
            title="Hourly forecast"
            description="Pantau perubahan cuaca dan temperatur berdasarkan waktu lokal."
            action={
              <div className="hour-window-controls">

                {[24, 48, 72, 168].map((value) => (
                  <button
                    key={value}
                    className={hourWindow === value ? "selected" : ""}
                    onClick={() => setHourWindow(value)}
                  >
                    {value === 168 ? "7 hari" : `${value} jam`}
                  </button>
                ))}

              </div>
            }
          />

          {weather && (
            <div className="hourly-panel">

              <div className="hourly-scroll">

                {hourlyData.map((hour, index) => (
                  <div
                    className="hourly-item"
                    key={hour.time}
                  >
                    <span className="hourly-time">
                      {index === 0 ? "Berikutnya" : hour.label}
                    </span>

                    <span className="hourly-icon">
                      <WeatherIcon code={hour.code} size={27}/>
                    </span>

                    <strong>
                      {hour.temperature?.toFixed(0) ?? "—"}°
                    </strong>

                    <span className="hourly-rain">
                      <Droplets size={12}/>
                      {hour.probability ?? "—"}%
                    </span>

                    <span className="hourly-wind">
                      <Wind size={12}/>
                      {hour.wind?.toFixed(0) ?? "—"}
                    </span>
                  </div>
                ))}

              </div>

              <div className="hourly-bottom">

                <span>
                  <Clock size={14}/>
                  Zona waktu {weather.timezone}
                </span>

                <span>
                  Data prakiraan per jam · Open-Meteo
                </span>

              </div>
            </div>
          )}

        </section>

        {/* ============================================= */}
        {/* SEVEN DAY FORECAST */}
        {/* ============================================= */}

        <section className="weather-section" id="forecast">

          <SectionHeading
            eyebrow="EXTENDED WEATHER OUTLOOK"
            title="Prakiraan 7 hari"
            description="Gambaran kondisi cuaca sepanjang minggu."
          />

          {weather && (
            <div className="daily-forecast-grid">

              {weather.daily.time.map((day, index) => {
                const code = weather.daily.weather_code[index];

                const uvMax = weather.daily.uv_index_max[index];
                const risk = uvCategory(uvMax);

                return (
                  <article
                    className={`daily-card ${
                      index === 0 ? "today-card" : ""
                    }`}
                    key={day}
                  >
                    <span className="daily-name">
                      {index === 0 ? "Hari ini" : formatDay(day)}
                    </span>

                    <span className="daily-weather-icon">
                      <WeatherIcon code={code} size={33}/>
                    </span>

                    <strong className="daily-description">
                      {getWeatherCondition(code).label}
                    </strong>

                    <div className="daily-temperatures">
                      <strong>
                        {Math.round(
                          weather.daily.temperature_2m_max[index]
                        )}°
                      </strong>

                      <span>
                        {Math.round(
                          weather.daily.temperature_2m_min[index]
                        )}°
                      </span>
                    </div>

                    <div className="daily-extra">

                      <span>
                        <Droplets size={13}/>
                        {weather.daily.precipitation_probability_max[index]}%
                      </span>

                      <span>
                        <Wind size={13}/>
                        {weather.daily.wind_speed_10m_max[index].toFixed(0)}
                      </span>

                      <span className={risk.color}>
                        <Sun size={13}/>
                        UV {uvMax.toFixed(1)}
                      </span>

                    </div>

                    <div className="daily-rain">
                      Total hujan

                      <strong>
                        {weather.daily.precipitation_sum[index].toFixed(1)} mm
                      </strong>
                    </div>

                  </article>
                );
              })}

            </div>
          )}

        </section>

        {/* ============================================= */}
        {/* WEATHER INTELLIGENCE CHARTS */}
        {/* ============================================= */}

        <section className="weather-section" id="charts">

          <SectionHeading
            eyebrow="METEOROLOGICAL DATA ANALYTICS"
            title="Weather intelligence charts"
            description="Analisis variabel cuaca untuk 48 jam berikutnya."
          />

          {weather && (
            <div className="charts-grid">

              {/* TEMPERATURE */}

              <ChartCard
                title="Temperatur"
                description="Temperature dan feels-like"
                icon={<Thermometer/>}
              >
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartData}>

                    <defs>
                      <linearGradient
                        id="tempFill"
                        x1="0"
                        y1="0"
                        x2="0"
                        y2="1"
                      >
                        <stop
                          offset="0%"
                          stopColor="#E5A2C2"
                          stopOpacity={0.42}
                        />

                        <stop
                          offset="95%"
                          stopColor="#E5A2C2"
                          stopOpacity={0.02}
                        />
                      </linearGradient>
                    </defs>

                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke="#EDF0F5"
                    />

                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 9, fill: "#969FB0" }}
                      interval={5}
                    />

                    <YAxis
                      tick={{ fontSize: 9, fill: "#969FB0" }}
                      unit="°"
                      width={35}
                    />

                    <Tooltip/>
                    <Legend wrapperStyle={{ fontSize: 10 }}/>

                    <Area
                      type="monotone"
                      dataKey="temperature"
                      name="Temperatur"
                      stroke="#DA8FB2"
                      fill="url(#tempFill)"
                      strokeWidth={2}
                      connectNulls
                    />

                    <Line
                      type="monotone"
                      dataKey="apparent"
                      name="Feels-like"
                      stroke="#8CAAD3"
                      strokeWidth={2}
                      dot={false}
                      connectNulls
                    />

                  </AreaChart>
                </ResponsiveContainer>
              </ChartCard>

              {/* PRECIPITATION */}

              <ChartCard
                title="Curah hujan"
                description="Presipitasi dan probabilitas hujan"
                icon={<CloudRain/>}
              >
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={chartData}>

                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke="#EDF0F5"
                    />

                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 9, fill: "#969FB0" }}
                      interval={5}
                    />

                    <YAxis
                      yAxisId="rain"
                      tick={{ fontSize: 9, fill: "#969FB0" }}
                      unit=" mm"
                      width={42}
                    />

                    <YAxis
                      yAxisId="prob"
                      orientation="right"
                      domain={[0, 100]}
                      tick={{ fontSize: 9, fill: "#969FB0" }}
                      unit="%"
                      width={38}
                    />

                    <Tooltip/>
                    <Legend wrapperStyle={{ fontSize: 10 }}/>

                    <Bar
                      yAxisId="rain"
                      dataKey="precipitation"
                      name="Curah hujan"
                      fill="#A9C7EA"
                      radius={[4, 4, 0, 0]}
                    />

                    <Line
                      yAxisId="prob"
                      dataKey="probability"
                      name="Probabilitas"
                      stroke="#DB91B5"
                      strokeWidth={2}
                      dot={false}
                    />

                  </ComposedChart>
                </ResponsiveContainer>
              </ChartCard>

              {/* WIND */}

              <ChartCard
                title="Kecepatan angin"
                description="Wind speed dan gusts"
                icon={<Wind/>}
              >
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartData}>

                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke="#EDF0F5"
                    />

                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 9, fill: "#969FB0" }}
                      interval={5}
                    />

                    <YAxis
                      tick={{ fontSize: 9, fill: "#969FB0" }}
                      unit=" km/j"
                      width={48}
                    />

                    <Tooltip/>
                    <Legend wrapperStyle={{ fontSize: 10 }}/>

                    <Area
                      type="monotone"
                      dataKey="wind"
                      name="Kecepatan angin"
                      stroke="#8EAED8"
                      fill="#DCEBFA"
                      fillOpacity={0.8}
                      strokeWidth={2}
                    />

                    <Line
                      type="monotone"
                      dataKey="gust"
                      name="Wind gusts"
                      stroke="#BF9BD6"
                      dot={false}
                      strokeWidth={2}
                    />

                  </AreaChart>
                </ResponsiveContainer>
              </ChartCard>

              {/* HUMIDITY */}

              <ChartCard
                title="Kelembapan udara"
                description="Relative humidity"
                icon={<Droplets/>}
              >
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartData}>

                    <defs>
                      <linearGradient
                        id="humidityFill"
                        x1="0"
                        y1="0"
                        x2="0"
                        y2="1"
                      >
                        <stop
                          offset="0%"
                          stopColor="#8BB8E3"
                          stopOpacity={0.4}
                        />

                        <stop
                          offset="100%"
                          stopColor="#8BB8E3"
                          stopOpacity={0.02}
                        />
                      </linearGradient>
                    </defs>

                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke="#EDF0F5"
                    />

                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 9, fill: "#969FB0" }}
                      interval={5}
                    />

                    <YAxis
                      domain={[0, 100]}
                      tick={{ fontSize: 9, fill: "#969FB0" }}
                      unit="%"
                      width={36}
                    />

                    <Tooltip/>

                    <Area
                      type="monotone"
                      dataKey="humidity"
                      name="Kelembapan"
                      stroke="#77A8D3"
                      fill="url(#humidityFill)"
                      strokeWidth={2}
                    />

                  </AreaChart>
                </ResponsiveContainer>
              </ChartCard>

              {/* PRESSURE */}

              <ChartCard
                title="Tekanan atmosfer"
                description="Mean sea-level pressure"
                icon={<Gauge/>}
              >
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData}>

                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke="#EDF0F5"
                    />

                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 9, fill: "#969FB0" }}
                      interval={5}
                    />

                    <YAxis
                      tick={{ fontSize: 9, fill: "#969FB0" }}
                      unit=" hPa"
                      width={55}
                    />

                    <Tooltip/>

                    <Line
                      type="monotone"
                      dataKey="pressure"
                      name="Tekanan"
                      stroke="#BF94C8"
                      strokeWidth={2.5}
                      dot={false}
                    />

                  </LineChart>
                </ResponsiveContainer>
              </ChartCard>

            </div>
          )}

        </section>

        {/* ============================================= */}
        {/* BMKG INDONESIA */}
        {/* ============================================= */}

        <section className="weather-section bmkg-section" id="bmkg">

          <SectionHeading
            eyebrow="INDONESIAN WEATHER SERVICE"
            title="Prakiraan resmi BMKG"
            description="Prakiraan cuaca desa dan kelurahan Indonesia dalam interval tiga jam."
          />

          <div className="bmkg-container">

            {/* BMKG HEADER */}

            <div className="bmkg-header">

              <div className="bmkg-brand">

                <span className="bmkg-emblem">
                  <CloudSun size={24}/>
                </span>

                <div>
                  <strong>BMKG Indonesia</strong>

                  <span>
                    Badan Meteorologi, Klimatologi, dan Geofisika
                  </span>
                </div>

              </div>

              <span className="bmkg-official">
                <Check size={13}/>
                SUMBER RESMI
              </span>

            </div>

            {/* SELECTED REGION */}

            <div className="bmkg-current-location">

              <MapPin size={17}/>

              <span>
                {bmkgLocation
                  ? [
                      bmkgLocation.desa,
                      bmkgLocation.kecamatan,
                      bmkgLocation.kotkab,
                      bmkgLocation.provinsi,
                    ].filter(Boolean).join(", ")
                  : `Mencari wilayah BMKG terdekat dari ${place.name}`}
              </span>

            </div>

            {/* BMKG LOADING */}

            {bmkgStatus === "loading" && (
              <div className="bmkg-loading">
                <LoaderCircle size={20} className="spin"/>
                Mengambil prakiraan BMKG...
              </div>
            )}

            {/* BMKG FORECAST */}

            {bmkgStatus === "ready" && bmkgForecast && (

              <>
                <div className="bmkg-forecast-grid">

                  {bmkgForecast.forecast.map((slot, index) => (

                    <article
                      className="bmkg-slot"
                      key={`${slot.localDatetime}-${index}`}
                    >

                      <span className="bmkg-time">
                        {slot.localDatetime?.slice(11, 16) ?? "—"}
                      </span>

                      <span className="bmkg-day">
                        {slot.localDatetime?.slice(0, 10) ?? ""}
                      </span>

                      <span className="bmkg-weather-icon">
                        <BmkgWeatherIcon
                          description={slot.weatherDescription}
                          size={25}
                        />
                      </span>

                      <strong>
                        {displayNumber(slot.temperature)}°C
                      </strong>

                      <span className="bmkg-description">
                        {slot.weatherDescription}
                      </span>

                      <span>
                        <Droplets size={12}/>
                        {displayNumber(slot.humidity)}%
                      </span>

                      <span>
                        <Wind size={12}/>
                        {displayNumber(slot.windSpeed)} km/j
                      </span>

                      <span>
                        {displayNumber(slot.precipitation)} mm
                      </span>

                    </article>

                  ))}

                </div>

                <div className="bmkg-analysis-date">

                  Waktu analisis BMKG:{" "}
                  {bmkgForecast.analysisDate ?? "Tidak tersedia"}

                  <span>
                    Total slot: {bmkgForecast.forecast.length}
                  </span>

                </div>
              </>

            )}

            {/* BMKG UNAVAILABLE */}

            {(bmkgStatus === "unavailable" ||
              bmkgStatus === "error") && (

              <div className="bmkg-unavailable">

                <Cloud size={25}/>

                <strong>
                  Wilayah BMKG belum ditemukan otomatis
                </strong>

                <p>{bmkgMessage}</p>

              </div>

            )}

            {/* MANUAL BMKG SEARCH */}

            <form
              className="bmkg-search"
              onSubmit={searchBmkg}
            >

              <Search size={17}/>

              <input
                value={bmkgQuery}
                onChange={(event) => {
                  setBmkgQuery(event.target.value);
                  setBmkgResults([]);
                }}
                placeholder="Cari nama desa atau kelurahan..."
              />

              <button
                type="submit"
                disabled={bmkgSearching}
              >
                {bmkgSearching ? "Mencari..." : "Cari wilayah"}
              </button>

            </form>

            {/* BMKG RESULTS */}

            {bmkgResults.length > 0 && (

              <div className="bmkg-results">

                {bmkgResults.map((item) => (

                  <button
                    key={item.adm4}
                    onClick={() => {
                      void loadBmkgForecast(item);
                    }}
                  >

                    <MapPin size={16}/>

                    <span>
                      <strong>{item.desa}</strong>

                      <small>
                        {[
                          item.kecamatan,
                          item.kotkab,
                          item.provinsi,
                        ].filter(Boolean).join(", ")}
                      </small>
                    </span>

                    <ChevronRight size={16}/>

                  </button>

                ))}

              </div>

            )}

            {/* BMKG LOCATION RESET */}

            {bmkgStatus === "ready" && (

              <button
                className="bmkg-change-location"
                onClick={() => {
                  setBmkgForecast(null);
                  setBmkgLocation(null);
                  setBmkgStatus("idle");
                }}
              >
                Pilih wilayah BMKG lainnya
              </button>

            )}

            <div className="bmkg-attribution">

              Sumber data prakiraan:{" "}

              <a
                href="https://data.bmkg.go.id/prakiraan-cuaca/"
                target="_blank"
                rel="noreferrer"
              >
                BMKG — Data Prakiraan Cuaca Terbuka
              </a>

            </div>

          </div>
        </section>

        {/* ============================================= */}
        {/* SOURCES */}
        {/* ============================================= */}

        <section className="weather-source-footer">

          <div>
            <strong>Data meteorologi</strong>

            <span>
              <a
                href="https://open-meteo.com/"
                target="_blank"
                rel="noreferrer"
              >
                Weather data by Open-Meteo
              </a>
            </span>
          </div>

          <div>
            <strong>Data Indonesia</strong>

            <span>
              <a
                href="https://www.bmkg.go.id/"
                target="_blank"
                rel="noreferrer"
              >
                Badan Meteorologi, Klimatologi, dan Geofisika
              </a>
            </span>
          </div>

          <div>
            <strong>Pembaruan terakhir</strong>
            <span>{formatLastUpdated(lastFetched)}</span>
          </div>

        </section>

        {/* FOOTER */}

        <footer className="weather-footer">

          <div>
            <strong>AurelPeramalCuaca</strong>

            <span>
              Memahami langit, menemani setiap langkah.
            </span>
          </div>

          <Link href="/radar">
            Jelajahi Weather Radar <ChevronRight size={15}/>
          </Link>

          <small>
            © 2026 AurelPeramalCuaca
          </small>

        </footer>

      </main>
    </div>
  );
}

// =====================================================
// 14. REUSABLE UI COMPONENTS
// =====================================================

function MetricCard({
  icon,
  label,
  value,
  detail,
  tone,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  detail: string;
  tone: string;
}) {
  return (
    <article className="live-metric-card">

      <span className={`live-metric-icon ${tone}`}>
        {icon}
      </span>

      <span className="live-metric-label">
        {label}
      </span>

      <strong>{value}</strong>

      <small>{detail}</small>

    </article>
  );
}

function DetailCard({
  icon,
  label,
  value,
  detail,
  className = "",
}: {
  icon: ReactNode;
  label: string;
  value: string;
  detail: string;
  className?: string;
}) {
  return (
    <article className={`detail-card ${className}`}>

      <span className="detail-icon">
        {icon}
      </span>

      <span className="detail-label">
        {label}
      </span>

      <strong>{value}</strong>

      <small>{detail}</small>

    </article>
  );
}

function SectionHeading({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow: string;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="weather-section-heading">

      <div>
        <span>{eyebrow}</span>

        <h2>{title}</h2>

        <p>{description}</p>
      </div>

      {action}

    </div>
  );
}

function ChartCard({
  title,
  description,
  icon,
  children,
}: {
  title: string;
  description: string;
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <article className="weather-chart-card">

      <div className="chart-heading">

        <span className="chart-icon">
          {icon}
        </span>

        <div>
          <strong>{title}</strong>
          <small>{description}</small>
        </div>

      </div>

      <div className="chart-canvas">
        {children}
      </div>

    </article>
  );
}