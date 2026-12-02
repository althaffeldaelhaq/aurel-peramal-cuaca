"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useState } from "react";

import type {
  Webcam,
  WebcamDestination,
  WebcamResponse,
} from "./types";

const CameraMap = dynamic(() => import("./CameraMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[450px] items-center justify-center rounded-3xl bg-slate-100 text-slate-500">
      Loading interactive map...
    </div>
  ),
});

const QUICK_DESTINATIONS = [
  "Jakarta",
  "Tokyo",
  "Sapporo",
  "Swiss Alps",
  "New York",
];

function getLiveUrl(camera: Webcam): string | null {
  const live = camera.player?.live;

  if (typeof live === "string") {
    return live;
  }

  if (live && live.available !== false) {
    return live.embed || live.link || live.url || null;
  }

  return null;
}

function formatDate(value?: string) {
  if (!value) return "Update time unavailable";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Update time unavailable";
  }

  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export default function WebcamsExplorer() {
  const [cameras, setCameras] = useState<Webcam[]>([]);
  const [destination, setDestination] =
    useState<WebcamDestination | null>(null);

  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [draft, setDraft] = useState("");
  const [activeSearch, setActiveSearch] = useState("");

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const loadCameras = useCallback(async (query: string) => {
    setError("");
    setRefreshing(true);

    try {
      const params = new URLSearchParams();

      if (query.trim()) {
        params.set("q", query.trim());
      }

      const response = await fetch(
        `/api/webcams?${params.toString()}`,
        { cache: "no-store" }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Unable to load webcams.");
      }

      const result = data as WebcamResponse;

      setCameras(result.webcams ?? []);
      setDestination(result.destination ?? null);

      setSelectedId((previousId) => {
        const stillExists = result.webcams?.some(
          (camera) => camera.webcamId === previousId
        );

        return stillExists
          ? previousId
          : result.webcams?.[0]?.webcamId ?? null;
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Something went wrong."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadCameras(activeSearch);

    // Refresh before Windy's free image URLs expire.
    const interval = window.setInterval(() => {
      void loadCameras(activeSearch);
    }, 7 * 60 * 1000);

    return () => window.clearInterval(interval);
  }, [activeSearch, loadCameras]);

  const selectedCamera = cameras.find(
    (camera) => camera.webcamId === selectedId
  );

  const submitSearch = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setActiveSearch(draft.trim());
  };

  const chooseDestination = (place: string) => {
    setDraft(place);
    setActiveSearch(place);
  };

  const liveUrl = selectedCamera
    ? getLiveUrl(selectedCamera)
    : null;

  const providerUrl = selectedCamera?.urls?.provider;

  return (
    <main className="min-h-screen bg-gradient-to-br from-sky-50 via-white to-pink-50 text-slate-900">
      <div className="mx-auto max-w-7xl px-5 py-12 sm:px-8">

        {/* HERO */}
        <section className="mb-10">
          <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-sky-200 bg-white/80 px-4 py-2 text-xs font-bold uppercase tracking-[0.18em] text-sky-700">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            Global camera explorer
          </div>

          <h1 className="max-w-4xl text-4xl font-black tracking-tight sm:text-6xl">
            Global Live Webcams
          </h1>

          <p className="mt-4 text-sm font-semibold uppercase tracking-[0.2em] text-slate-500 sm:text-base">
            Explore the world through real cameras
          </p>

          <p className="mt-3 max-w-2xl text-slate-600">
            Explore real camera locations, view recent webcam
            updates, and open available live feeds from their
            original providers.
          </p>
        </section>

        {/* SEARCH */}
        <section className="mb-10 rounded-3xl border border-white bg-white/90 p-5 shadow-xl shadow-sky-100/60 sm:p-7">
          <form
            onSubmit={submitSearch}
            className="flex flex-col gap-3 sm:flex-row"
          >
            <input
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder="Search city or destination..."
              className="min-h-14 flex-1 rounded-2xl border border-slate-200 bg-slate-50 px-5 text-sm outline-none transition focus:border-sky-400 focus:ring-4 focus:ring-sky-100"
            />

            <button
              type="submit"
              disabled={loading || draft.trim().length < 2}
              className="min-h-14 rounded-2xl bg-sky-600 px-8 font-bold text-white transition hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Search cameras
            </button>
          </form>

          <div className="mt-5 flex flex-wrap items-center gap-2">
            <span className="mr-1 text-xs font-bold uppercase tracking-wider text-slate-400">
              Explore:
            </span>

            {QUICK_DESTINATIONS.map((place) => (
              <button
                key={place}
                type="button"
                onClick={() => chooseDestination(place)}
                className={`rounded-full border px-4 py-2 text-sm font-semibold transition ${
                  activeSearch === place
                    ? "border-sky-600 bg-sky-600 text-white"
                    : "border-slate-200 bg-white text-slate-600 hover:border-sky-300 hover:text-sky-700"
                }`}
              >
                {place}
              </button>
            ))}
          </div>
        </section>

        {/* STATUS */}
        <section className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold">
              {destination
                ? `Cameras near ${destination.name}`
                : "Popular cameras around the world"}
            </h2>

            <p className="mt-1 text-sm text-slate-500">
              {cameras.length} cameras loaded
              {destination?.country
                ? ` · ${destination.country}`
                : ""}
            </p>
          </div>

          <button
            type="button"
            onClick={() => void loadCameras(activeSearch)}
            disabled={refreshing}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-600 hover:border-sky-300 disabled:opacity-50"
          >
            {refreshing ? "Refreshing..." : "↻ Refresh"}
          </button>
        </section>

        {error && (
          <div className="mb-6 rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-700">
            {error}
          </div>
        )}

        {/* FEATURED PLAYER */}
        {selectedCamera && (
          <section className="mb-12 grid gap-6 lg:grid-cols-[1.7fr_1fr]">
            <div className="overflow-hidden rounded-3xl border border-slate-200 bg-slate-950 shadow-xl">
              <div className="flex items-center justify-between gap-3 px-5 py-4 text-white">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Selected camera
                  </p>
                  <h3 className="mt-1 font-bold">
                    {selectedCamera.title}
                  </h3>
                </div>

                <span className="rounded-full bg-sky-400/15 px-3 py-1 text-xs font-bold text-sky-300">
                  WINDY PLAYER
                </span>
              </div>

              {selectedCamera.player?.day ? (
                <iframe
                  key={`${selectedCamera.webcamId}-${selectedCamera.player.day}`}
                  src={selectedCamera.player.day}
                  title={`${selectedCamera.title} webcam timelapse`}
                  className="aspect-video w-full border-0"
                  allow="autoplay; fullscreen; picture-in-picture"
                  allowFullScreen
                  loading="lazy"
                  referrerPolicy="strict-origin-when-cross-origin"
                />
              ) : selectedCamera.images?.current?.preview ? (
                <a
                  href={selectedCamera.urls?.detail || "https://www.windy.com/"}
                  target="_blank"
                  rel="noreferrer"
                  className="block bg-black"
                >
                  <img
                    src={selectedCamera.images.current.preview}
                    alt={selectedCamera.title}
                    className="aspect-video w-full object-contain"
                  />
                </a>
              ) : (
                <div className="flex aspect-video items-center justify-center text-slate-400">
                  No player or image available.
                </div>
              )}

              <div className="flex flex-wrap gap-3 px-5 py-4">
                {liveUrl && (
                  <a
                    href={liveUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-xl bg-rose-600 px-5 py-3 text-sm font-bold text-white hover:bg-rose-700"
                  >
                    OPEN LIVE FEED ↗
                  </a>
                )}

                {providerUrl && (
                  <a
                    href={providerUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-xl border border-slate-600 px-5 py-3 text-sm font-semibold text-white hover:bg-slate-800"
                  >
                    OPEN CAMERA PROVIDER ↗
                  </a>
                )}

                {selectedCamera.urls?.detail && (
                  <a
                    href={selectedCamera.urls.detail}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-xl border border-slate-600 px-5 py-3 text-sm font-semibold text-white hover:bg-slate-800"
                  >
                    WINDY CAMERA PAGE ↗
                  </a>
                )}
              </div>
            </div>

            {/* CAMERA DETAILS */}
            <aside className="rounded-3xl border border-slate-200 bg-white p-6 shadow-lg shadow-sky-100/40">
              <p className="text-xs font-bold uppercase tracking-widest text-sky-600">
                Camera information
              </p>

              <h3 className="mt-3 text-2xl font-black">
                {selectedCamera.title}
              </h3>

              <p className="mt-2 text-sm text-slate-500">
                {selectedCamera.location?.city || "Unknown city"}
                {selectedCamera.location?.region
                  ? `, ${selectedCamera.location.region}`
                  : ""}
                {selectedCamera.location?.country
                  ? `, ${selectedCamera.location.country}`
                  : ""}
              </p>

              <div className="my-6 grid grid-cols-2 gap-3">
                <div className="rounded-2xl bg-sky-50 p-4">
                  <p className="text-xs text-slate-500">Status</p>
                  <p className="mt-1 font-bold">
                    {selectedCamera.status === "active"
                      ? "Active"
                      : "Inactive"}
                  </p>
                </div>

                <div className="rounded-2xl bg-pink-50 p-4">
                  <p className="text-xs text-slate-500">Views</p>
                  <p className="mt-1 font-bold">
                    {(
                      selectedCamera.viewCount ?? 0
                    ).toLocaleString("en-US")}
                  </p>
                </div>
              </div>

              <div className="space-y-4 text-sm">
                <div>
                  <p className="text-slate-400">Last updated</p>
                  <p className="mt-1 font-semibold">
                    {formatDate(selectedCamera.lastUpdatedOn)}
                  </p>
                </div>

                <div>
                  <p className="text-slate-400">Camera type</p>
                  <p className="mt-1 font-semibold">
                    {selectedCamera.categories
                      ?.map((category) => category.name)
                      .join(", ") || "General"}
                  </p>
                </div>
              </div>

              <div className="mt-6 rounded-2xl bg-amber-50 p-4 text-xs leading-5 text-amber-800">
                {liveUrl
                  ? "A live-feed link is available. Open it to view the original provider feed."
                  : "This camera currently provides a Windy timelapse or recent snapshot, not a confirmed embedded live video stream."}
              </div>
            </aside>
          </section>
        )}

        {/* MAP */}
        <section className="mb-12">
          <div className="mb-5">
            <p className="text-xs font-bold uppercase tracking-widest text-sky-600">
              Explore locations
            </p>
            <h2 className="mt-2 text-2xl font-black">
              Interactive camera map
            </h2>
            <p className="mt-2 text-sm text-slate-500">
              Select a camera marker to open its details and player.
            </p>
          </div>

          <CameraMap
            cameras={cameras}
            destination={destination}
            onSelect={setSelectedId}
          />
        </section>

        {/* CAMERA GRID */}
        <section>
          <div className="mb-5">
            <p className="text-xs font-bold uppercase tracking-widest text-sky-600">
              Camera directory
            </p>
            <h2 className="mt-2 text-2xl font-black">
              Explore webcams
            </h2>
          </div>

          {loading && cameras.length === 0 ? (
            <div className="rounded-3xl bg-white p-10 text-center text-slate-500">
              Loading webcams...
            </div>
          ) : cameras.length === 0 ? (
            <div className="rounded-3xl bg-white p-10 text-center text-slate-500">
              No webcams found for this destination.
              Try another city or destination.
            </div>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {cameras.map((camera) => {
                const image =
                  camera.images?.current?.preview ||
                  camera.images?.current?.thumbnail ||
                  camera.images?.current?.icon;

                const hasLiveLink = Boolean(getLiveUrl(camera));

                return (
                  <article
                    key={camera.webcamId}
                    className={`overflow-hidden rounded-3xl border bg-white shadow-lg shadow-sky-100/30 transition hover:-translate-y-1 hover:shadow-xl ${
                      selectedId === camera.webcamId
                        ? "border-sky-500 ring-2 ring-sky-100"
                        : "border-slate-200"
                    }`}
                  >
                    <div className="relative bg-slate-100">
                      {image && camera.urls?.detail ? (
                        <a
                          href={camera.urls.detail}
                          target="_blank"
                          rel="noreferrer"
                          title="Open webcam on Windy"
                        >
                          <img
                            src={image}
                            alt={camera.title}
                            loading="lazy"
                            className="aspect-video w-full object-contain"
                          />
                        </a>
                      ) : (
                        <div className="flex aspect-video items-center justify-center text-slate-400">
                          Webcam image unavailable
                        </div>
                      )}

                      <span
                        className={`absolute left-3 top-3 rounded-full px-3 py-1 text-[10px] font-black uppercase tracking-wider text-white ${
                          hasLiveLink
                            ? "bg-rose-600"
                            : "bg-slate-700"
                        }`}
                      >
                        {hasLiveLink ? "Live link available" : "Timelapse"}
                      </span>
                    </div>

                    <div className="p-5">
                      <h3 className="font-bold">
                        {camera.title}
                      </h3>

                      <p className="mt-1 text-sm text-slate-500">
                        {camera.location?.city || "Unknown location"}
                        {camera.location?.country
                          ? `, ${camera.location.country}`
                          : ""}
                      </p>

                      <div className="mt-4 flex items-center justify-between gap-3">
                        <span className="text-xs text-slate-400">
                          Updated {formatDate(camera.lastUpdatedOn)}
                        </span>

                        <button
                          type="button"
                          onClick={() => {
                            setSelectedId(camera.webcamId);
                            window.scrollTo({
                              top: 0,
                              behavior: "smooth",
                            });
                          }}
                          className="shrink-0 rounded-xl bg-sky-600 px-4 py-2 text-xs font-bold text-white hover:bg-sky-700"
                        >
                          View camera
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* ATTRIBUTION */}
        <footer className="mt-14 border-t border-slate-200 pt-6 text-center text-xs leading-6 text-slate-500">
          Webcams provided by{" "}
          <a
            href="https://www.windy.com/"
            target="_blank"
            rel="noreferrer"
            className="font-bold text-sky-700 underline"
          >
            Windy.com
          </a>
          {" "}—{" "}
          <a
            href="https://www.windy.com/webcams/add"
            target="_blank"
            rel="noreferrer"
            className="font-bold text-sky-700 underline"
          >
            add a webcam
          </a>
          <p className="mt-1">
            Location search powered by Open-Meteo / GeoNames.
          </p>
        </footer>
      </div>
    </main>
  );
}