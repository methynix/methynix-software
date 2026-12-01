// Labels shared by the public Gym pages and the dashboard panel.
export const TRACKS = [
  { key: "math", label: "Mathematics · AI · Quantum", short: "Math", glyph: "∑" },
  { key: "c", label: "Low-level C", short: "C", glyph: "{ }" },
];

export const KINDS = {
  explorable: { label: "Explorable", ext: "live", blurb: "Interactive: push the sliders, watch the maths move." },
  note: { label: "Note", ext: "md", blurb: "A written explanation or derivation." },
  experiment: { label: "Experiment", ext: "ipynb", blurb: "Code and the results it produced." },
  book: { label: "Bookshelf", ext: "shelf", blurb: "Books read, and what they left behind." },
  project: { label: "Project", ext: "c", blurb: "Something built close to the metal." },
};

export const KINDS_BY_TRACK = {
  math: ["explorable", "note", "experiment", "book"],
  c: ["project"],
};

export const BOOK_STATUS = [
  { value: "", label: "—" },
  { value: "planned", label: "Planned" },
  { value: "reading", label: "Reading" },
  { value: "finished", label: "Finished" },
];

export const GYM_URL = "/gym";
