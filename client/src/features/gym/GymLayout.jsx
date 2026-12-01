import { Link, Outlet } from "react-router-dom";
import { SITE } from "../../constants/site";

// The Gym is its own world: no business navigation, a workbench look.
export const GymLayout = () => (
  <div className="relative min-h-screen bg-ink text-text font-sans">
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-0">
      <div className="absolute inset-0 opacity-[0.06] [background-image:linear-gradient(to_right,#F4F3EF_1px,transparent_1px),linear-gradient(to_bottom,#F4F3EF_1px,transparent_1px)] [background-size:48px_48px] [mask-image:radial-gradient(80%_60%_at_50%_0%,#000,transparent)]" />
      <div className="absolute inset-0 bg-[radial-gradient(50%_40%_at_80%_0%,rgba(79,209,197,0.12),transparent_70%),radial-gradient(40%_30%_at_0%_30%,rgba(227,184,115,0.07),transparent_70%)]" />
    </div>

    <header className="relative z-10 border-b border-line">
      <div className="max-w-page mx-auto px-5 md:px-8 h-14 flex items-center justify-between">
        <Link to="/gym" className="flex items-center gap-2.5 font-mono text-sm">
          <img src={SITE.assets.logo} alt="" className="h-6 w-6 rounded-full object-contain" />
          <span className="text-faint">~/methynix/</span>
          <span className="text-accent">gym</span>
          <span className="inline-block h-4 w-2 bg-accent/80 animate-pulse" aria-hidden="true" />
        </Link>
        <Link to="/" className="font-mono text-xs text-dim hover:text-text transition-colors">
          methynix.com ↗
        </Link>
      </div>
    </header>

    <main className="relative z-10">
      <Outlet />
    </main>

    <footer className="relative z-10 border-t border-line mt-24">
      <div className="max-w-page mx-auto px-5 md:px-8 py-8 flex flex-wrap items-center justify-between gap-3 font-mono text-xs text-faint">
        <span>Built in {SITE.city.split(",")[0]}. Demos run on your own device.</span>
        <Link to="/contact" className="hover:text-text transition-colors">Need something built? Start a project →</Link>
      </div>
    </footer>
  </div>
);
