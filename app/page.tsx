
import WeatherDashboard from "../components/weather/WeatherDashboard";
import Link from "next/link";

export default function Home() {
  return (
    <>
      <WeatherDashboard />

      {/* AUREL FEATURE SHORTCUTS */}
      <section className="mx-auto mt-12 w-full max-w-7xl px-5 pb-12 sm:px-8">

        <div className="mb-7">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-sky-600">
            Explore Aurel
          </p>

          <h2 className="mt-2 text-3xl font-black text-slate-800">
            Discover More Weather Tools
          </h2>

          <p className="mt-2 text-sm text-slate-500">
            Explore advanced weather experiences powered by Aurel.
          </p>
        </div>

        <div className="grid gap-5 md:grid-cols-2">

          {/* WEBCAMS */}
          <Link
            href="/webcams"
            className="group rounded-3xl border border-sky-100 bg-gradient-to-br from-sky-50 to-white p-7 shadow-lg shadow-sky-100/50 transition duration-300 hover:-translate-y-1 hover:shadow-xl"
          >
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-sky-100 text-3xl">
              📹
            </div>

            <h3 className="mt-5 text-2xl font-black text-slate-800">
              Global Live Webcams
            </h3>

            <p className="mt-2 text-sm leading-6 text-slate-500">
              Explore real-world destinations through publicly
              available webcams from around the globe.
            </p>

            <div className="mt-6 font-bold text-sky-600 transition group-hover:translate-x-1">
              Explore webcams →
            </div>
          </Link>

          {/* AI ASSISTANT */}
          <Link
            href="/assistant"
            className="group rounded-3xl border border-pink-100 bg-gradient-to-br from-pink-50 to-white p-7 shadow-lg shadow-pink-100/50 transition duration-300 hover:-translate-y-1 hover:shadow-xl"
          >
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-pink-100 text-3xl">
              🤖
            </div>

            <h3 className="mt-5 text-2xl font-black text-slate-800">
              Aurel AI Assistant
            </h3>

            <p className="mt-2 text-sm leading-6 text-slate-500">
              Get intelligent weather analysis, rainfall insights,
              risk assessments, and personalized recommendations.
            </p>

            <div className="mt-6 font-bold text-pink-600 transition group-hover:translate-x-1">
              Chat with Aurel AI →
            </div>
          </Link>

        </div>
      </section>
    </>
  );
}
