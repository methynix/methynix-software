import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { gymApi } from "./gymApi";
import { Markdown } from "./Markdown";
import { KINDS, BOOK_STATUS } from "./constants";

// A demo page is only framed when it uses http(s) and lives on another origin
// than this site, so it can run scripts without any access to our storage/DOM.
const safeHttpUrl = (url) => {
  try {
    const u = new URL(url);
    return u.protocol === "https:" || u.protocol === "http:" ? u : null;
  } catch {
    return null;
  }
};

const canEmbed = (url) => {
  const u = safeHttpUrl(url);
  return Boolean(u && u.origin !== window.location.origin);
};

const DemoPanel = ({ demo, title }) => {
  const [running, setRunning] = useState(false);
  const label = demo.label || "Run the demo";
  const safeDemo = safeHttpUrl(demo.url);
  const embeddable = demo.type === "embed" && canEmbed(demo.url);
  const href = safeDemo ? safeDemo.href : "";

  return (
    <section id="demo" className="mt-10 rounded-2xl border border-line bg-surface/70 overflow-hidden scroll-mt-6">
      <div className="flex items-center gap-2 px-4 py-2.5 border-b border-line bg-raised/60 font-mono text-xs">
        <span className="text-accent">▶</span>
        <span className="text-dim truncate">live demo — {title}</span>
        {embeddable && running ? (
          <a href={href} target="_blank" rel="noopener noreferrer" className="ml-auto text-faint hover:text-text">open full screen ↗</a>
        ) : null}
      </div>
      {embeddable && running ? (
        <iframe
          title={`${title} demo`}
          src={href}
          sandbox="allow-scripts allow-same-origin allow-pointer-lock allow-forms"
          referrerPolicy="no-referrer"
          className="block w-full h-[70vh] min-h-[420px] bg-ink"
        />
      ) : (
        <div className="p-8 text-center">
          <p className="text-sm text-dim max-w-md mx-auto">
            {embeddable
              ? "This runs on your own device, in a sandboxed frame. Nothing is sent to us."
              : "This demo is hosted elsewhere and opens in a new tab."}
          </p>
          {embeddable ? (
            <button onClick={() => setRunning(true)} className="mt-5 px-6 py-3 rounded-lg bg-accent text-accentInk font-medium hover:bg-accentDeep hover:text-text transition-colors">
              ▶ {label}
            </button>
          ) : (
            <a href={href} target="_blank" rel="noopener noreferrer" className="mt-5 inline-flex px-6 py-3 rounded-lg bg-accent text-accentInk font-medium hover:bg-accentDeep hover:text-text transition-colors">
              {label} ↗
            </a>
          )}
        </div>
      )}
    </section>
  );
};

export const GymEntry = () => {
  const { slug } = useParams();
  const [state, setState] = useState({ slug: null, entry: undefined });
  const top = useRef(null);

  useEffect(() => {
    let active = true;
    gymApi
      .get(slug)
      .then((e) => {
        if (!active) return;
        setState({ slug, entry: e });
        document.title = `${e.title} · Programming Gym`;
      })
      .catch(() => {
        if (active) setState({ slug, entry: null });
      });
    return () => {
      active = false;
    };
  }, [slug]);

  const entry = state.slug === slug ? state.entry : undefined;

  if (entry === undefined) return <p className="max-w-page mx-auto px-5 md:px-8 py-20 font-mono text-sm text-faint">loading…</p>;
  if (entry === null) {
    return (
      <div className="max-w-page mx-auto px-5 md:px-8 py-24">
        <p className="font-mono text-sm text-dim">That entry was not found.</p>
        <Link to="/gym" className="mt-4 inline-block font-mono text-sm text-accent">← back to the gym</Link>
      </div>
    );
  }

  const hasDemo = entry.demo.type !== "none" && entry.demo.url;
  const status = BOOK_STATUS.find((s) => s.value === entry.book_status)?.label;

  return (
    <article ref={top} className="max-w-3xl mx-auto px-5 md:px-8 pt-12 pb-8">
      <Link to="/gym" className="font-mono text-xs text-faint hover:text-text">← gym</Link>

      <div className="mt-8 flex flex-wrap items-center gap-2 font-mono text-[11px] uppercase tracking-label">
        <span className="text-accent">{entry.track === "math" ? "Math" : "Low-level C"}</span>
        <span className="text-faint">/ {KINDS[entry.kind]?.label}</span>
      </div>
      <h1 className="mt-3 font-display text-4xl md:text-5xl font-semibold tracking-tight leading-[1.08]">{entry.title}</h1>
      {entry.author ? <p className="mt-2 font-mono text-sm text-dim">by {entry.author}{status ? ` · ${status.toLowerCase()}` : ""}</p> : null}
      {entry.summary ? <p className="mt-5 text-lg text-dim leading-relaxed">{entry.summary}</p> : null}

      <div className="mt-6 flex flex-wrap gap-3">
        {hasDemo ? (
          <a href="#demo" className="px-5 py-2.5 rounded-lg bg-accent text-accentInk text-sm font-medium hover:bg-accentDeep hover:text-text transition-colors">▶ Run the demo</a>
        ) : null}
        {entry.repo_url ? (
          <a href={entry.repo_url} target="_blank" rel="noopener noreferrer" className="px-5 py-2.5 rounded-lg border border-line text-sm hover:border-accent hover:text-accent transition-colors">⌥ Source on GitHub ↗</a>
        ) : null}
        <Link to="/contact" className="px-5 py-2.5 rounded-lg border border-line text-sm text-dim hover:border-accent hover:text-accent transition-colors">Request a live walkthrough</Link>
      </div>

      {entry.tags.length ? (
        <p className="mt-5 flex flex-wrap gap-x-3 font-mono text-xs text-faint">{entry.tags.map((t) => <span key={t}>#{t}</span>)}</p>
      ) : null}

      {entry.cover_url ? <img src={entry.cover_url} alt="" className="mt-8 w-full rounded-2xl border border-line" /> : null}

      {hasDemo ? <DemoPanel demo={entry.demo} title={entry.title} /> : null}

      <div className="mt-8">
        <Markdown>{entry.body}</Markdown>
      </div>
    </article>
  );
};
