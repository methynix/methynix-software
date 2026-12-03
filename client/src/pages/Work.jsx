import { useEffect, useState } from "react";
import apiClient from "../api/apiClient";
import { ProjectThumb } from "../components/ProjectThumb";
import { SkeletonWorkGrid } from "../components/ui/Skeleton";
import { ANIMATION_REEL } from "../constants/site";

const typeLabel = {
  web: "Website",
  mobile: "Mobile app",
  desktop: "Desktop app",
};


const reel = ANIMATION_REEL.filter((a) => a.src);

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

  if (project.url) {
    return (
      <a href={project.url} target="_blank" rel="noopener noreferrer" className={cls}>
        {card}
      </a>
    );
  }
  return <div className={cls}>{card}</div>;
};

export const Work = () => {
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiClient
      .get("/projects")
      .then((res) => setProjects(res.data.data || []))
      .catch(() => setProjects([]))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="max-w-page mx-auto px-5 md:px-8 py-16 md:py-20">
      <p className="eyebrow mb-5">Work</p>
      <h1 className="font-display text-4xl md:text-5xl font-semibold tracking-tight max-w-3xl leading-tight">
        Things we have built
      </h1>
      <p className="mt-6 text-lg text-dim max-w-2xl leading-relaxed">
        Websites, apps and software we have shipped. New work is added here as it
        goes live.
      </p>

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
              <Button as="link" to="/contact">Start a project</Button>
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
        </div>
        {reel.length === 0 ? (
          <p className="text-dim">
            Our reel is being cut. Want an advert or explainer? <a className="text-accent" href="/contact">Tell us what you need</a>.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {reel.map((a) => (
              <article key={a.id} className="rounded-xl overflow-hidden border border-line bg-surface">
                <video
                  className="aspect-video w-full bg-black object-cover"
                  src={a.src}
                  poster={a.poster || undefined}
                  controls
                  playsInline
                  preload="none"
                />
                <div className="p-5">
                  <h3 className="font-display text-lg font-medium">{a.name}</h3>
                  <p className="text-sm text-dim mt-1">{a.blurb}</p>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
