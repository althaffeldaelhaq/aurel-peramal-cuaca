"use client";

import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";

type WeatherLocation = {
  id?: number | null;
  name: string;
  admin1?: string;
  country?: string;
  latitude: number;
  longitude: number;
  timezone?: string;
};

type ChatMessage = {
  role: "user" | "assistant";
  content: string;
  id: string;
};

type WeatherSnapshot = {
  location: { name: string; admin1: string; country: string };
  timezone: string;
  retrievedAt: string;
  current: {
    time: string | null;
    temperatureC: number | null;
    feelsLikeC: number | null;
    condition: string;
    humidityPercent: number | null;
    precipitationMm: number | null;
    cloudCoverPercent: number | null;
    windSpeedKmh: number | null;
    windGustKmh: number | null;
    pressureMslHpa: number | null;
  };
  risks: {
    basis: string;
    indicators: string[];
    metrics: {
      rainProbabilityMaxPercent: number;
      precipitationTotal12hMm: number;
      windGustMaxKmh: number;
      temperatureMax12hC: number | null;
      uvIndexMax12h: number;
    };
  };
  next12Hours: Array<{
    time: string;
    temperatureC: number | null;
    precipitationProbabilityPercent: number | null;
    precipitationMm: number | null;
    condition: string;
  }>;
};

const DEFAULT_LOCATION: WeatherLocation = {
  name: "Jakarta",
  admin1: "Jakarta",
  country: "Indonesia",
  latitude: -6.2088,
  longitude: 106.8456,
  timezone: "Asia/Jakarta",
};

const QUICK_PROMPTS = [
  "Analisis peluang hujan 12 jam ke depan.",
  "Apakah aman untuk aktivitas outdoor hari ini?",
  "Apa yang sebaiknya saya persiapkan untuk cuaca hari ini?",
  "Jelaskan kondisi cuaca dan risiko utamanya.",
];

function formatNumber(value: number | null | undefined, suffix = "") {
  return typeof value === "number" && Number.isFinite(value)
    ? `${Math.round(value * 10) / 10}${suffix}`
    : "—";
}

function formatRetrievedAt(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Baru saja";
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function makeId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export default function AurelAssistantPage() {
  const [location, setLocation] = useState<WeatherLocation>(DEFAULT_LOCATION);
  const [locationQuery, setLocationQuery] = useState(DEFAULT_LOCATION.name);
  const [locationResults, setLocationResults] = useState<WeatherLocation[]>([]);
  const [searchingLocation, setSearchingLocation] = useState(false);
  const [showLocationResults, setShowLocationResults] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      content:
        "Halo! Aku Aurel AI, analis cuaca pribadimu. Aku akan membaca data cuaca aktual dan prakiraan untuk lokasi yang kamu pilih, lalu menjelaskannya dengan bahasa yang mudah dipahami.\n\nTanyakan tentang hujan, panas, angin, UV, perjalanan, atau aktivitas outdoor.",
    },
  ]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [weather, setWeather] = useState<WeatherSnapshot | null>(null);
  const [usingMyLocation, setUsingMyLocation] = useState(false);
  const [geoError, setGeoError] = useState("");
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("aurel-ai-location-v1");
      if (!saved) return;
      const parsed = JSON.parse(saved) as WeatherLocation;
      if (
        parsed &&
        typeof parsed.name === "string" &&
        typeof parsed.latitude === "number" &&
        typeof parsed.longitude === "number"
      ) {
        setLocation(parsed);
        setLocationQuery(parsed.name);
      }
    } catch {
      // Ignore invalid local preferences and use the default city.
    }
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages, sending]);

  async function searchLocations(event?: FormEvent) {
    event?.preventDefault();
    const query = locationQuery.trim();
    if (query.length < 2) {
      setError("Ketik minimal 2 karakter nama kota.");
      return;
    }

    setSearchingLocation(true);
    setError("");
    setShowLocationResults(true);
    try {
      const response = await fetch("/api/ai-assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "search", query }),
      });
      const data = (await response.json()) as {
        results?: WeatherLocation[];
        error?: string;
      };
      if (!response.ok) throw new Error(data.error || "Pencarian lokasi gagal.");
      setLocationResults(data.results ?? []);
      if (!data.results?.length) setError("Lokasi tidak ditemukan. Coba nama kota lain.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Pencarian lokasi gagal.");
      setLocationResults([]);
    } finally {
      setSearchingLocation(false);
    }
  }

  function chooseLocation(nextLocation: WeatherLocation) {
    setLocation(nextLocation);
    setLocationQuery(nextLocation.name);
    setShowLocationResults(false);
    setLocationResults([]);
    setWeather(null);
    setError("");
    setMessages([
      {
        id: makeId(),
        role: "assistant",
        content: `Lokasi analisis diubah ke ${nextLocation.name}${nextLocation.admin1 ? `, ${nextLocation.admin1}` : ""}${nextLocation.country ? `, ${nextLocation.country}` : ""}. Silakan tanyakan kondisi cuaca di lokasi ini.`,
      },
    ]);
    try {
      localStorage.setItem("aurel-ai-location-v1", JSON.stringify(nextLocation));
    } catch {
      // Location selection still works when browser storage is unavailable.
    }
  }

  function useDeviceLocation() {
    setGeoError("");
    if (!navigator.geolocation) {
      setGeoError("Browser ini tidak mendukung geolocation.");
      return;
    }
    setUsingMyLocation(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const nextLocation: WeatherLocation = {
          name: "Lokasi saya",
          admin1: "",
          country: "",
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          timezone: "auto",
        };
        chooseLocation(nextLocation);
        setUsingMyLocation(false);
      },
      (geoPositionError) => {
        setGeoError(
          geoPositionError.code === geoPositionError.PERMISSION_DENIED
            ? "Izin lokasi ditolak. Aktifkan location permission di browser atau cari kota secara manual."
            : "Lokasi perangkat tidak berhasil didapatkan. Coba lagi atau cari kota secara manual.",
        );
        setUsingMyLocation(false);
      },
      { enableHighAccuracy: false, timeout: 12_000, maximumAge: 300_000 },
    );
  }

  async function sendMessage(event?: FormEvent, suggestedMessage?: string) {
    event?.preventDefault();
    const message = (suggestedMessage ?? input).trim();
    if (!message || sending) return;

    const previousMessages = messages;
    const userMessage: ChatMessage = {
      id: makeId(),
      role: "user",
      content: message,
    };
    setMessages((current) => [...current, userMessage]);
    setInput("");
    setSending(true);
    setError("");

    try {
      const history = previousMessages
        .filter((item) => item.id !== "welcome")
        .slice(-10)
        .map(({ role, content }) => ({ role, content }));

      const response = await fetch("/api/ai-assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "chat",
          message,
          location,
          history,
        }),
      });
      const data = (await response.json()) as {
        answer?: string;
        weather?: WeatherSnapshot;
        error?: string;
      };

      if (!response.ok) throw new Error(data.error || "Aurel AI gagal menjawab.");
      if (!data.answer) throw new Error("Aurel AI mengirim jawaban kosong.");
      setWeather(data.weather ?? null);
      setMessages((current) => [
        ...current,
        { id: makeId(), role: "assistant", content: data.answer as string },
      ]);
    } catch (err) {
      const messageText = err instanceof Error ? err.message : "Terjadi kesalahan saat menghubungi Aurel AI.";
      setError(messageText);
      setMessages((current) => [
        ...current,
        {
          id: makeId(),
          role: "assistant",
          content: "Maaf, aku belum bisa memproses analisis ini. Periksa pesan error di atas lalu coba lagi.",
        },
      ]);
    } finally {
      setSending(false);
      window.setTimeout(() => textareaRef.current?.focus(), 0);
    }
  }

  function resetConversation() {
    setError("");
    setWeather(null);
    setMessages([
      {
        id: makeId(),
        role: "assistant",
        content: "Percakapan baru dimulai. Aku siap menganalisis cuaca berdasarkan data terbaru untuk lokasi pilihanmu.",
      },
    ]);
  }

  const current = weather?.current;

  return (
    <main className="min-h-screen bg-[radial-gradient(circle_at_top_left,_#dbeafe_0,_transparent_35%),radial-gradient(circle_at_top_right,_#fce7f3_0,_transparent_32%),linear-gradient(135deg,#f8fbff_0%,#fffafd_52%,#f2f8ff_100%)] text-slate-800">
      <div className="mx-auto max-w-7xl px-4 py-7 sm:px-6 lg:px-8 lg:py-10">
        <header className="mb-7 flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-sky-200/80 bg-white/80 px-3 py-1.5 text-[11px] font-bold uppercase tracking-[0.19em] text-sky-700 shadow-sm">
              <span className="h-2 w-2 rounded-full bg-emerald-500 shadow-[0_0_0_4px_rgba(16,185,129,0.12)]" />
              AurelPeramalCuaca · Weather Intelligence
            </div>
            <h1 className="text-3xl font-black tracking-tight text-slate-900 sm:text-5xl">
              Aurel <span className="bg-gradient-to-r from-sky-600 to-fuchsia-500 bg-clip-text text-transparent">AI</span>
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600 sm:text-base">
              Your personal weather analyst. Tanya, pahami, dan rencanakan aktivitas berdasarkan data cuaca aktual.
            </p>
          </div>
          <button
            type="button"
            onClick={resetConversation}
            className="inline-flex items-center justify-center gap-2 self-start rounded-2xl border border-white bg-white/85 px-4 py-3 text-sm font-bold text-slate-600 shadow-sm transition hover:-translate-y-0.5 hover:border-sky-200 hover:text-sky-700 sm:self-center"
          >
            <span aria-hidden="true">＋</span> New conversation
          </button>
        </header>

        <section className="mb-6 rounded-[28px] border border-white/90 bg-white/80 p-4 shadow-[0_18px_60px_-35px_rgba(59,130,246,0.35)] backdrop-blur-xl sm:p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.16em] text-slate-400">Analysis location</p>
              <p className="mt-1 text-sm font-bold text-slate-800">{location.name}{location.admin1 ? `, ${location.admin1}` : ""}{location.country ? `, ${location.country}` : ""}</p>
            </div>
            <button
              type="button"
              onClick={useDeviceLocation}
              disabled={usingMyLocation}
              className="rounded-xl border border-sky-100 bg-sky-50 px-3 py-2 text-xs font-bold text-sky-700 transition hover:bg-sky-100 disabled:opacity-60"
            >
              {usingMyLocation ? "Getting location…" : "◎ Use my location"}
            </button>
          </div>
          <form onSubmit={searchLocations} className="flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <input
                value={locationQuery}
                onChange={(event) => setLocationQuery(event.target.value)}
                onFocus={() => locationResults.length > 0 && setShowLocationResults(true)}
                placeholder="Search city or destination…"
                className="min-h-12 w-full rounded-2xl border border-slate-200 bg-slate-50/80 px-4 text-sm outline-none transition placeholder:text-slate-400 focus:border-sky-300 focus:bg-white focus:ring-4 focus:ring-sky-100"
              />
              {showLocationResults && locationResults.length > 0 && (
                <div className="absolute z-20 mt-2 max-h-64 w-full overflow-y-auto rounded-2xl border border-slate-200 bg-white p-2 shadow-2xl">
                  {locationResults.map((result, index) => (
                    <button
                      type="button"
                      key={`${result.id ?? result.name}-${index}`}
                      onClick={() => chooseLocation(result)}
                      className="flex w-full items-start justify-between rounded-xl px-3 py-3 text-left transition hover:bg-sky-50"
                    >
                      <span>
                        <span className="block text-sm font-bold text-slate-800">{result.name}</span>
                        <span className="mt-0.5 block text-xs text-slate-500">{[result.admin1, result.country].filter(Boolean).join(", ")}</span>
                      </span>
                      <span className="text-xs font-semibold text-sky-600">Select →</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
            <button
              type="submit"
              disabled={searchingLocation || locationQuery.trim().length < 2}
              className="min-h-12 rounded-2xl bg-gradient-to-r from-sky-600 to-blue-600 px-6 text-sm font-bold text-white shadow-lg shadow-sky-200 transition hover:-translate-y-0.5 hover:shadow-xl disabled:cursor-not-allowed disabled:opacity-50"
            >
              {searchingLocation ? "Searching…" : "Search location"}
            </button>
          </form>
          {geoError && <p className="mt-3 text-xs font-medium text-rose-600">{geoError}</p>}
          {showLocationResults && locationResults.length === 0 && !searchingLocation && error && (
            <p className="mt-3 text-xs font-medium text-rose-600">{error}</p>
          )}
        </section>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
          <section className="flex min-h-[620px] flex-col overflow-hidden rounded-[30px] border border-white bg-white/85 shadow-[0_22px_70px_-38px_rgba(71,85,105,0.38)] backdrop-blur-xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 sm:px-7">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-100 to-pink-100 text-xl">☁️</div>
                <div>
                  <h2 className="text-sm font-extrabold text-slate-900">Chat with Aurel AI</h2>
                  <p className="mt-0.5 text-xs text-slate-500">Weather-aware analysis · Bahasa Indonesia</p>
                </div>
              </div>
              <span className="rounded-full border border-emerald-100 bg-emerald-50 px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider text-emerald-700">AI ready</span>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto px-4 py-6 sm:px-7">
              {messages.map((message) => (
                <div key={message.id} className={`flex ${message.role === "user" ? "justify-end" : "justify-start"}`}>
                  <div className={`max-w-[92%] rounded-[22px] px-4 py-3.5 sm:max-w-[86%] sm:px-5 ${message.role === "user" ? "rounded-br-md bg-gradient-to-br from-sky-600 to-blue-600 text-white shadow-lg shadow-sky-100" : "rounded-bl-md border border-slate-100 bg-gradient-to-br from-slate-50 to-sky-50/60 text-slate-700"}`}>
                    <div className={`mb-2 text-[10px] font-extrabold uppercase tracking-[0.14em] ${message.role === "user" ? "text-sky-100" : "text-sky-700"}`}>
                      {message.role === "user" ? "You" : "Aurel AI"}
                    </div>
                    <p className="whitespace-pre-wrap break-words text-sm leading-7">{message.content}</p>
                  </div>
                </div>
              ))}
              {sending && (
                <div className="flex justify-start">
                  <div className="rounded-[22px] rounded-bl-md border border-slate-100 bg-slate-50 px-5 py-4 text-sm text-slate-500">
                    <span className="mr-2 inline-flex gap-1 align-middle"><i className="h-1.5 w-1.5 animate-bounce rounded-full bg-sky-500" /><i className="h-1.5 w-1.5 animate-bounce rounded-full bg-sky-500 [animation-delay:120ms]" /><i className="h-1.5 w-1.5 animate-bounce rounded-full bg-sky-500 [animation-delay:240ms]" /></span>
                    Menganalisis data cuaca…
                  </div>
                </div>
              )}
              <div ref={bottomRef} />
            </div>

            {error && (
              <div className="mx-4 mb-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium leading-5 text-rose-700 sm:mx-7">
                {error}
              </div>
            )}

            <div className="border-t border-slate-100 bg-white/80 p-4 sm:p-6">
              <div className="mb-3 flex gap-2 overflow-x-auto pb-1">
                {QUICK_PROMPTS.map((prompt) => (
                  <button
                    type="button"
                    key={prompt}
                    disabled={sending}
                    onClick={() => void sendMessage(undefined, prompt)}
                    className="shrink-0 rounded-full border border-sky-100 bg-sky-50/80 px-3 py-2 text-[11px] font-semibold text-sky-700 transition hover:border-sky-300 hover:bg-sky-100 disabled:opacity-50"
                  >
                    {prompt}
                  </button>
                ))}
              </div>
              <form onSubmit={(event) => void sendMessage(event)} className="flex items-end gap-2 rounded-[22px] border border-slate-200 bg-slate-50 p-2 transition focus-within:border-sky-300 focus-within:bg-white focus-within:ring-4 focus-within:ring-sky-100">
                <textarea
                  ref={textareaRef}
                  value={input}
                  onChange={(event) => setInput(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && !event.shiftKey) {
                      event.preventDefault();
                      void sendMessage();
                    }
                  }}
                  rows={2}
                  maxLength={1200}
                  placeholder="Tanyakan kondisi cuaca, risiko hujan, atau rencana aktivitas…"
                  className="max-h-36 min-h-[52px] flex-1 resize-y bg-transparent px-3 py-3 text-sm leading-6 text-slate-700 outline-none placeholder:text-slate-400"
                />
                <button
                  type="submit"
                  disabled={!input.trim() || sending}
                  aria-label="Send message"
                  className="mb-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-600 to-blue-600 text-lg font-bold text-white shadow-md shadow-sky-200 transition hover:scale-105 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  ↑
                </button>
              </form>
              <p className="mt-2 text-[10px] text-slate-400">Enter untuk mengirim · Shift + Enter untuk baris baru</p>
            </div>
          </section>

          <aside className="space-y-5">
            <section className="rounded-[28px] border border-white bg-white/85 p-5 shadow-[0_18px_55px_-38px_rgba(59,130,246,0.35)] backdrop-blur-xl">
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-slate-400">Weather context</p>
                  <h3 className="mt-1 text-sm font-extrabold text-slate-900">{weather?.location.name ?? location.name}</h3>
                </div>
                <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-bold text-slate-500">Live API</span>
              </div>
              {current ? (
                <>
                  <div className="rounded-2xl bg-gradient-to-br from-sky-50 via-white to-pink-50 p-4">
                    <div className="flex items-end justify-between gap-2">
                      <div>
                        <p className="text-4xl font-black tracking-tight text-slate-900">{formatNumber(current.temperatureC, "°C")}</p>
                        <p className="mt-1 text-xs font-semibold text-slate-500">{current.condition}</p>
                      </div>
                      <div className="text-right text-xs text-slate-500">
                        <p>Feels like</p>
                        <p className="mt-1 text-lg font-extrabold text-slate-700">{formatNumber(current.feelsLikeC, "°C")}</p>
                      </div>
                    </div>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    {[
                      ["Humidity", formatNumber(current.humidityPercent, "%")],
                      ["Wind", formatNumber(current.windSpeedKmh, " km/h")],
                      ["Rain now", formatNumber(current.precipitationMm, " mm")],
                      ["Cloud cover", formatNumber(current.cloudCoverPercent, "%")],
                      ["Pressure", formatNumber(current.pressureMslHpa, " hPa")],
                      ["Wind gust", formatNumber(current.windGustKmh, " km/h")],
                    ].map(([label, value]) => (
                      <div key={label} className="rounded-2xl bg-slate-50 p-3">
                        <p className="text-[10px] font-semibold text-slate-400">{label}</p>
                        <p className="mt-1 text-sm font-extrabold text-slate-800">{value}</p>
                      </div>
                    ))}
                  </div>
                  <p className="mt-3 text-[10px] leading-5 text-slate-400">Data diterima: {formatRetrievedAt(weather.retrievedAt)} · Waktu lokal model: {weather.timezone}</p>
                </>
              ) : (
                <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/80 px-4 py-7 text-center">
                  <div className="text-2xl">🌤️</div>
                  <p className="mt-2 text-xs font-semibold text-slate-600">Weather context belum dimuat</p>
                  <p className="mt-1 text-[11px] leading-5 text-slate-400">Kirim pertanyaan untuk mengambil kondisi cuaca aktual dari provider.</p>
                </div>
              )}
            </section>

            <section className="rounded-[28px] border border-white bg-white/85 p-5 shadow-[0_18px_55px_-38px_rgba(244,114,182,0.35)] backdrop-blur-xl">
              <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-slate-400">Risk indicators</p>
              <h3 className="mt-1 text-sm font-extrabold text-slate-900">Next 12 hours</h3>
              {weather?.risks ? (
                <>
                  <div className="mt-3 space-y-2">
                    {weather.risks.indicators.map((indicator, index) => (
                      <div key={`${indicator}-${index}`} className="flex gap-2 rounded-xl bg-amber-50/80 p-3 text-[11px] leading-5 text-amber-900">
                        <span aria-hidden="true">{index === 0 ? "◈" : "•"}</span>
                        <span>{indicator}</span>
                      </div>
                    ))}
                  </div>
                  <p className="mt-3 text-[10px] leading-5 text-slate-400">{weather.risks.basis}</p>
                </>
              ) : (
                <p className="mt-3 rounded-2xl bg-slate-50 p-4 text-xs leading-5 text-slate-500">Indikator hujan, angin, panas, dan UV akan muncul setelah analisis pertama.</p>
              )}
            </section>

            <section className="rounded-[28px] border border-sky-100 bg-gradient-to-br from-sky-50/90 to-pink-50/80 p-5">
              <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-sky-700">Data transparency</p>
              <p className="mt-2 text-xs leading-6 text-slate-600">Analisis AI menggunakan data model cuaca Open-Meteo. Indikator risiko bukan peringatan resmi BMKG dan prakiraan tidak menjamin kondisi aktual.</p>
              <a href="https://open-meteo.com/" target="_blank" rel="noreferrer" className="mt-3 inline-flex text-[11px] font-extrabold text-sky-700 underline underline-offset-4">Weather data by Open-Meteo ↗</a>
              <a href="https://www.bmkg.go.id/" target="_blank" rel="noreferrer" className="mt-2 block text-[11px] font-bold text-slate-600 underline underline-offset-4">Official BMKG information ↗</a>
            </section>
          </aside>
        </div>

        <footer className="mt-7 text-center text-[10px] leading-5 text-slate-400">
          Aurel AI is an informational weather assistant. For official warnings and emergency instructions, follow BMKG and local authorities.
        </footer>
      </div>
    </main>
  );
}