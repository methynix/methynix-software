import ReactMarkdown from "react-markdown";
import remarkMath from "remark-math";
import remarkGfm from "remark-gfm";
import rehypeKatex from "rehype-katex";
import "katex/dist/katex.min.css";

// Entry write-ups: Markdown with tables, code blocks and LaTeX maths
// ($inline$ and $$display$$). Raw HTML is never rendered.
const parts = {
  h2: (p) => <h2 className="font-display text-2xl font-semibold mt-10 mb-3" {...p} />,
  h3: (p) => <h3 className="font-display text-xl font-semibold mt-8 mb-2" {...p} />,
  p: (p) => <p className="text-dim leading-relaxed my-4" {...p} />,
  a: (p) => <a className="text-accent underline underline-offset-4 hover:text-sand" target="_blank" rel="noopener noreferrer" {...p} />,
  ul: (p) => <ul className="list-disc pl-6 my-4 space-y-1.5 text-dim" {...p} />,
  ol: (p) => <ol className="list-decimal pl-6 my-4 space-y-1.5 text-dim" {...p} />,
  blockquote: (p) => <blockquote className="border-l-2 border-accent/60 pl-4 my-5 text-dim italic" {...p} />,
  hr: () => <hr className="my-8 border-line" />,
  pre: (p) => <pre className="my-5 overflow-x-auto rounded-xl border border-line bg-ink p-4 text-[13px] leading-relaxed font-mono text-text" {...p} />,
  code: ({ className, children, ...p }) =>
    className ? (
      <code className={className} {...p}>{children}</code>
    ) : (
      <code className="rounded bg-raised px-1.5 py-0.5 font-mono text-[0.9em] text-sand" {...p}>{children}</code>
    ),
  table: (p) => (
    <div className="my-5 overflow-x-auto">
      <table className="w-full text-sm border border-line" {...p} />
    </div>
  ),
  th: (p) => <th className="border border-line bg-raised px-3 py-2 text-left font-medium" {...p} />,
  td: (p) => <td className="border border-line px-3 py-2 text-dim" {...p} />,
  img: (p) => <img className="my-5 rounded-xl border border-line max-w-full" loading="lazy" alt="" {...p} />,
};

export const Markdown = ({ children }) => (
  <ReactMarkdown remarkPlugins={[remarkGfm, remarkMath]} rehypePlugins={[rehypeKatex]} components={parts} skipHtml>
    {children || ""}
  </ReactMarkdown>
);
