import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { gymApi } from "./gymApi";
import { TRACKS, KINDS } from "./constants";

const Card = ({ e }) => (
  <Link
    to={`/gym/${e.slug}`}
    className="group flex flex-col rounded-xl border border-line bg-surface/70 overflow-hidden hover:border-accent/50 transition-colors"
  >
    <div className="flex items-center gap-1.5 px-3.5 py-2.5 border-b border-line bg-raised/60">
      <span className="h-2.5 w-2.5 rounded-full bg-red-400/70" />
      <span className="h-2.5 w-2.5 rounded-full bg-sand/70" />
      <span className="h-2.5 w-2.5 rounded-full bg-accent/70" />
      <span className="ml-2 font-mono text-[11px] text-faint truncate">{e.slug}.{KINDS[e.kind]?.ext || "txt"}</span>
    </div>
    {e.cover_url ? <img src={e.cover_url} alt="" loading="lazy" className="aspect-[16/8] w-full object-cover" /> : null}
    <div className="flex flex-1 flex-col p-5">
      <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-label">
        <span className="text-accent">{e.track === "math" ? "Math" : "C"}</span>
        <span className="text-faint">/ {KINDS[e.kind]?.label}</span>
        {e.featured ? <span className="ml-auto text-sand">★ featured</span> : null}
      </div>
      <h3 className="mt-3 font-display text-lg font-semibold leading-snug group-hover:text-accent transition-colors">{e.title}</h3>
      {e.author ? <p className="mt-1 font-mono text-xs text-faint">{e.author}</p> : null}
      {e.summary ? <p className="mt-2 text-sm text-dim leading-relaxed line-clamp-3">{e.summary}</p> : null}
      <div className="mt-auto pt-4 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] text-faint">
        {e.demo.type !== "none" ? <span className="text-accent">▶ live demo</span> : null}
        {e.repo_url ? <span>⌥ source</span> : null}
        {e.book_status ? <span>{e.book_status}</span> : null}
        {e.tags.slice(0, 3).map((t) => <span key={t}>#{t}</span>)}
      </div>
    </div>
  </Link>
);

export const GymHome = () => {
  const [entries, setEntries] = useState(null);
  const [failed, setFailed] = useState(false);
  const [track, setTrack] = useState("all");

  useEffect(() => {
    document.title = "Programming Gym · Methynix";
    gymApi.list().then(setEntries).catch(() => { setEntries([]); setFailed(true); });
  }, []);

  const shown = useMemo(() => (entries || []).filter((e) => track === "all" || e.track === track), [entries, track]);
  const count = (k) => (entries || []).filter((e) => e.track === k).length;

  return (
    <>
      <section className="max-w-page mx-auto px-5 md:px-8 pt-16 md:pt-24 pb-12">
        <p className="font-mono text-sm text-faint">
          <span className="text-accent">$</span> whoami
        </p>
        <p className="font-mono text-sm text-dim mt-1">a software studio that also does things nobody asked for</p>
        <h1 className="mt-8 font-display font-semibold tracking-tight leading-[1.02] text-5xl sm:text-6xl md:text-7xl">
          Programming <span className="bg-gradient-to-r from-accent to-sand bg-clip-text text-transparent">Gym</span>
        </h1>
        <p className="mt-6 max-w-2xl text-lg text-dim leading-relaxed">
          Where we train. Mathematics behind AI and quantum computing, and C written close to the machine to see how things
          really work. Everything here has the explanation, the source, and where possible a demo you can run yourself.
        </p>
      </section>

      <section className="max-w-page mx-auto px-5 md:px-8 grid grid-cols-1 md:grid-cols-2 gap-4">
        {[
          { t: TRACKS[0], text: "Linear algebra, gradients, qubits and gates. Interactive pages you can push around, written derivations, experiments with real results, and the books behind them." },
          { t: TRACKS[1], text: "Pointers, memory, allocators, file formats and a database. Small programs that show what the machine is doing, with the source and, where possible, a build you can run here." },
        ].map(({ t, text }) => (
          <button
            key={t.key}
            onClick={() => setTrack(track === t.key ? "all" : t.key)}
            className={`text-left rounded-2xl border p-6 transition-colors ${track === t.key ? "border-accent/60 bg-accent/5" : "border-line bg-surface/50 hover:border-accent/40"}`}
          >
            <div className="flex items-start justify-between">
              <span className="font-mono text-3xl text-accent">{t.glyph}</span>
              <span className="font-mono text-xs text-faint">{entries ? `${count(t.key)} entries` : ""}</span>
            </div>
            <h2 className="mt-4 font-display text-xl font-semibold">{t.label}</h2>
            <p className="mt-2 text-sm text-dim leading-relaxed">{text}</p>
          </button>
        ))}
      </section>

      <section className="max-w-page mx-auto px-5 md:px-8 mt-14">
        <div className="flex flex-wrap items-center gap-2 mb-6 font-mono text-xs">
          {[{ key: "all", short: "all" }, ...TRACKS].map((t) => (
            <button key={t.key} onClick={() => setTrack(t.key)} className={`px-3 py-1.5 rounded-md border ${track === t.key ? "border-accent text-accent" : "border-line text-dim hover:text-text"}`}>
              {t.short.toLowerCase()}
            </button>
          ))}
          <span className="ml-auto text-faint">{entries ? `${shown.length} shown` : "loading…"}</span>
        </div>

        {!entries ? (
          <p className="font-mono text-sm text-faint">loading entries…</p>
        ) : shown.length === 0 ? (
          <div className="rounded-xl border border-dashed border-line p-10 text-center">
            <p className="font-mono text-sm text-dim">{failed ? "Could not load the entries. Try again in a moment." : "The first experiments are being set up. Check back soon."}</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {shown.map((e) => <Card key={e.id} e={e} />)}
          </div>
        )}
      </section>
    </>
  );
};
