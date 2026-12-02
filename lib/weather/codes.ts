export type WeatherCondition = {
  label: string;
  english: string;
  category:
    | "clear"
    | "cloudy"
    | "fog"
    | "rain"
    | "snow"
    | "storm";
};

const WEATHER_CODES: Record<number, WeatherCondition> = {
  0: {
    label: "Cerah",
    english: "Clear sky",
    category: "clear",
  },
  1: {
    label: "Cerah sebagian",
    english: "Mainly clear",
    category: "clear",
  },
  2: {
    label: "Cerah berawan",
    english: "Partly cloudy",
    category: "cloudy",
  },
  3: {
    label: "Berawan",
    english: "Overcast",
    category: "cloudy",
  },
  45: {
    label: "Kabut",
    english: "Fog",
    category: "fog",
  },
  48: {
    label: "Kabut tebal",
    english: "Depositing rime fog",
    category: "fog",
  },
  51: {
    label: "Gerimis ringan",
    english: "Light drizzle",
    category: "rain",
  },
  53: {
    label: "Gerimis sedang",
    english: "Moderate drizzle",
    category: "rain",
  },
  55: {
    label: "Gerimis lebat",
    english: "Dense drizzle",
    category: "rain",
  },
  56: {
    label: "Gerimis beku ringan",
    english: "Light freezing drizzle",
    category: "snow",
  },
  57: {
    label: "Gerimis beku lebat",
    english: "Dense freezing drizzle",
    category: "snow",
  },
  61: {
    label: "Hujan ringan",
    english: "Slight rain",
    category: "rain",
  },
  63: {
    label: "Hujan sedang",
    english: "Moderate rain",
    category: "rain",
  },
  65: {
    label: "Hujan lebat",
    english: "Heavy rain",
    category: "rain",
  },
  66: {
    label: "Hujan beku ringan",
    english: "Light freezing rain",
    category: "snow",
  },
  67: {
    label: "Hujan beku lebat",
    english: "Heavy freezing rain",
    category: "snow",
  },
  71: {
    label: "Salju ringan",
    english: "Slight snowfall",
    category: "snow",
  },
  73: {
    label: "Salju sedang",
    english: "Moderate snowfall",
    category: "snow",
  },
  75: {
    label: "Salju lebat",
    english: "Heavy snowfall",
    category: "snow",
  },
  77: {
    label: "Butiran salju",
    english: "Snow grains",
    category: "snow",
  },
  80: {
    label: "Hujan lokal ringan",
    english: "Slight rain showers",
    category: "rain",
  },
  81: {
    label: "Hujan lokal sedang",
    english: "Moderate rain showers",
    category: "rain",
  },
  82: {
    label: "Hujan lokal lebat",
    english: "Violent rain showers",
    category: "rain",
  },
  85: {
    label: "Hujan salju ringan",
    english: "Slight snow showers",
    category: "snow",
  },
  86: {
    label: "Hujan salju lebat",
    english: "Heavy snow showers",
    category: "snow",
  },
  95: {
    label: "Badai petir",
    english: "Thunderstorm",
    category: "storm",
  },
  96: {
    label: "Badai petir dan hujan es ringan",
    english: "Thunderstorm with slight hail",
    category: "storm",
  },
  99: {
    label: "Badai petir dan hujan es lebat",
    english: "Thunderstorm with heavy hail",
    category: "storm",
  },
};

export function getWeatherCondition(
  code: number | null | undefined
): WeatherCondition {
  if (code === null || code === undefined) {
    return {
      label: "Tidak tersedia",
      english: "Unavailable",
      category: "cloudy",
    };
  }

  return (
    WEATHER_CODES[code] ?? {
      label: "Kondisi cuaca tidak diketahui",
      english: "Unknown weather",
      category: "cloudy",
    }
  );
}

export function getWindDirection(degrees: number): string {
  const directions = [
    "Utara",
    "Timur Laut",
    "Timur",
    "Tenggara",
    "Selatan",
    "Barat Daya",
    "Barat",
    "Barat Laut",
  ];

  const normalized = ((degrees % 360) + 360) % 360;

  return directions[
    Math.round(normalized / 45) % 8
  ];
}

export function getWeatherIconName(
  code: number | null | undefined
): string {
  const category = getWeatherCondition(code).category;

  switch (category) {
    case "clear":
      return "sun";
    case "cloudy":
      return "cloud-sun";
    case "fog":
      return "cloud-fog";
    case "rain":
      return "cloud-rain";
    case "snow":
      return "snowflake";
    case "storm":
      return "cloud-lightning";
    default:
      return "cloud";
  }
}