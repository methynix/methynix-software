import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import apiClient from "../api/apiClient";

const safeHttpUrl = (v) => {
  if (!v) return null;
  try {
    const u = new URL(String(v).trim());
    return u.protocol === "https:" || u.protocol === "http:" ? u.href : null;
  } catch {
    return null;
  }
};
import { ProjectThumb } from "../components/ProjectThumb";
import { UpdatesPrompt, openUpdatesPrompt } from "../components/UpdatesPrompt";
import { SITE } from "../constants/site";
import { SkeletonWorkGrid } from "../components/ui/Skeleton";

const typeLabel = {
  web: "Website",
  mobile: "Mobile app",
  desktop: "Desktop app",
};


const youtubeId = (url = "") => {
  const m = String(url).match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([\w-]{11})/);
  return m ? m[1] : null;
};

const AnimationViewer = ({ item, onClose }) => {
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const yt = youtubeId(item.youtube_url);
  return (
    <div className="fixed inset-0 z-[150] flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-black/85" onClick={onClose} />
      <div className="relative w-full max-w-4xl">
        <div className="aspect-video bg-black rounded-xl overflow-hidden">
          {item.video_url ? (
            <video src={item.video_url} poster={item.thumbnail_url || undefined} controls autoPlay playsInline preload="metadata" className="w-full h-full" />
          ) : yt ? (
            <iframe
              src={`https://www.youtube-nocookie.com/embed/${yt}?autoplay=1&rel=0`}
              title={item.title}
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
              allowFullScreen
              className="w-full h-full"
            />
          ) : null}
        </div>
        <div className="mt-4 flex items-start justify-between gap-4">
          <div>
            <h3 className="font-display text-xl font-semibold">{item.title}</h3>
            {item.summary ? <p className="text-dim text-sm mt-1">{item.summary}</p> : null}
          </div>
          <div className="flex items-center gap-4 shrink-0 text-sm">
            {item.video_url && safeHttpUrl(item.youtube_url) ? (
              <a href={safeHttpUrl(item.youtube_url)} target="_blank" rel="noopener noreferrer" className="text-accent hover:underline">Watch on YouTube</a>
            ) : null}
            <button onClick={onClose} className="text-dim hover:text-text">Close</button>
          </div>
        </div>
      </div>
    </div>
  );
};

const WorkCard = ({ project }) => {
  const card = (
    <>
      <div className="aspect-[16/10] overflow-hidden">
        <ProjectThumb
          imageUrl={project.image_url}
          name={project.name}
          className="group-hover:scale-[1.03] transition-transform duration-500"
        />
      </div>
      <div className="p-5">
        <div className="flex items-center justify-between gap-3">
          <h3 className="font-display text-lg font-medium">{project.name}</h3>
          <span className="font-mono text-[10px] uppercase tracking-label text-faint shrink-0">
            {typeLabel[project.type] || "Project"}
          </span>
        </div>
        {project.summary ? (
          <p className="text-sm text-dim mt-2 leading-relaxed">{project.summary}</p>
        ) : null}
        {project.url ? (
          <span className="inline-block mt-3 text-sm text-accent link-underline">Visit site</span>
        ) : null}
      </div>
    </>
  );

  const cls =
    "group block rounded-xl overflow-hidden border border-line bg-surface hover:border-accent/40 transition-colors";

  const safeUrl = safeHttpUrl(project.url);
  if (safeUrl) {
    return (
      <a href={safeUrl} target="_blank" rel="noopener noreferrer" className={cls}>
        {card}
      </a>
    );
  }
  return <div className={cls}>{card}</div>;
};

export const Work = () => {
  const [projects, setProjects] = useState([]);
  const [reel, setReel] = useState([]);
  const [playing, setPlaying] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiClient.get("/animations").then((r) => setReel(r.data.data || [])).catch(() => setReel([]));
  }, []);

  useEffect(() => {
    apiClient
      .get("/projects")
      .then((res) => setProjects(res.data.data || []))
      .catch(() => setProjects([]))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="max-w-page mx-auto px-5 md:px-8 py-16 md:py-20">
      <UpdatesPrompt source="work" />
      <p className="eyebrow mb-5">Work</p>
      <h1 className="font-display text-4xl md:text-5xl font-semibold tracking-tight max-w-3xl leading-tight">
        Things we have built
      </h1>
      <p className="mt-6 text-lg text-dim max-w-2xl leading-relaxed">
        Websites, apps and software we have shipped. New work is added here as it
        goes live.
      </p>
      <button
        onClick={openUpdatesPrompt}
        className="mt-6 px-5 py-2.5 rounded-lg border border-accent/50 text-accent hover:bg-accent hover:text-accentInk transition-colors text-sm font-medium"
      >
        Get updates from us
      </button>

      <section className="mt-12">
        <div className="flex items-baseline justify-between border-b border-line pb-3 mb-6">
          <h2 className="font-display text-2xl font-semibold">Software</h2>
          {!loading ? (
            <span className="font-mono text-xs text-faint">
              {projects.length} {projects.length === 1 ? "project" : "projects"}
            </span>
          ) : null}
        </div>

        {loading ? (
          <SkeletonWorkGrid />
        ) : projects.length === 0 ? (
          <div className="rounded-xl border border-dashed border-line bg-surface px-6 py-14 text-center">
            <p className="font-display text-xl">Our first projects are being added here.</p>
            <p className="text-dim mt-2">Check back soon, or start one with us.</p>
            <div className="mt-6 flex justify-center">
              <Link to="/contact" className="px-5 py-2.5 rounded-lg bg-accent text-accentInk text-sm font-medium hover:bg-accentDeep hover:text-text transition-colors">
                Start a project
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {projects.map((p) => (
              <WorkCard key={p.id} project={p} />
            ))}
          </div>
        )}
      </section>

      <section className="mt-16">
        <div className="flex items-baseline justify-between border-b border-line pb-3 mb-6">
          <h2 className="font-display text-2xl font-semibold">Animation</h2>
          <a href={SITE.animation.youtube} target="_blank" rel="noreferrer" className="text-sm text-accent hover:underline">
            Watch more on YouTube
          </a>
        </div>
        {reel.length === 0 ? (
          <p className="text-dim">
            New animation work is added here as it is finished. Want an advert or explainer?{" "}
            <a className="text-accent" href="/contact">Tell us what you need</a>.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {reel.map((a) => (
              <button
                key={a.id}
                onClick={() => setPlaying(a)}
                className="group text-left rounded-xl overflow-hidden border border-line bg-surface hover:border-sand/40 transition-colors"
              >
                <div className="aspect-video relative bg-raised overflow-hidden">
                  {a.thumbnail_url ? (
                    <img src={a.thumbnail_url} alt={a.title} loading="lazy" className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500" />
                  ) : null}
                  <span className="absolute inset-0 flex items-center justify-center bg-black/25 group-hover:bg-black/10 transition-colors">
                    <svg viewBox="0 0 24 24" className="w-12 h-12 text-white drop-shadow group-hover:scale-110 transition-transform" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>
                  </span>
                </div>
                <div className="p-5">
                  <h3 className="font-display text-lg font-medium">{a.title}</h3>
                  {a.summary ? <p className="text-sm text-dim mt-1">{a.summary}</p> : null}
                </div>
              </button>
            ))}
          </div>
        )}
        <a
          href={SITE.animation.github}
          target="_blank"
          rel="noreferrer"
          className="mt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-line bg-surface p-5 hover:border-sand/40 transition-colors"
        >
          <div>
            <p className="font-display text-lg font-medium">Animation Studio on GitHub</p>
            <p className="text-sm text-dim mt-1">
              Our Moho character rigs and a growing library of assets, open for you to explore and reuse.
            </p>
          </div>
          <span className="font-mono text-xs uppercase tracking-label text-accent shrink-0">View repository →</span>
        </a>
      </section>
      {playing ? <AnimationViewer item={playing} onClose={() => setPlaying(null)} /> : null}
    </div>
  );
};
