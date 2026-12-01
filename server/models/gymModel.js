const mongoose = require("mongoose");

// Programming Gym: things explored for the love of it. Math and AI/quantum on
// one track, low-level C on the other. Kept apart from the client business.
const TRACKS = ["math", "c"];
// Math entries come in four shapes; every C entry is a "project".
const KINDS = ["explorable", "note", "experiment", "book", "project"];
const DEMO_TYPES = ["none", "embed", "link"];
const BOOK_STATUS = ["", "planned", "reading", "finished"];

const gymSchema = new mongoose.Schema({
  track: { type: String, enum: TRACKS, required: true },
  kind: { type: String, enum: KINDS, required: true },
  title: { type: String, required: true },
  slug: { type: String, required: true, unique: true },
  summary: { type: String, default: "" },
  // Markdown, with maths between $...$ and $$...$$.
  body: { type: String, default: "" },
  cover_url: { type: String, default: "" },
  tags: [{ type: String }],
  repo_url: { type: String, default: "" },
  // "embed" runs a hosted page (for example a WebAssembly build) in a sandboxed
  // frame; "link" just points to an external demo.
  demo: {
    type: { type: String, enum: DEMO_TYPES, default: "none" },
    url: { type: String, default: "" },
    label: { type: String, default: "" },
  },
  // Only used by bookshelf entries.
  author: { type: String, default: "" },
  book_status: { type: String, enum: BOOK_STATUS, default: "" },
  published: { type: Boolean, default: false },
  featured: { type: Boolean, default: false },
  order: { type: Number, default: 0 },
  created_at: { type: Date, default: Date.now },
  updated_at: { type: Date, default: Date.now },
});

const Gym = mongoose.models.GymEntry || mongoose.model("GymEntry", gymSchema);

const serialize = (d) => ({
  id: d._id.toString(),
  track: d.track,
  kind: d.kind,
  title: d.title,
  slug: d.slug,
  summary: d.summary || "",
  body: d.body || "",
  cover_url: d.cover_url || "",
  tags: d.tags || [],
  repo_url: d.repo_url || "",
  demo: { type: d.demo?.type || "none", url: d.demo?.url || "", label: d.demo?.label || "" },
  author: d.author || "",
  book_status: d.book_status || "",
  published: Boolean(d.published),
  featured: Boolean(d.featured),
  order: d.order || 0,
  created_at: d.created_at,
  updated_at: d.updated_at,
});

exports.TRACKS = TRACKS;
exports.KINDS = KINDS;
exports.DEMO_TYPES = DEMO_TYPES;
exports.BOOK_STATUS = BOOK_STATUS;

const SORT = { featured: -1, order: 1, created_at: -1 };

exports.all = async ({ publishedOnly = false } = {}) => {
  const docs = await Gym.find(publishedOnly ? { published: true } : {}).sort(SORT).lean();
  return docs.map(serialize);
};

exports.findBySlug = async (slug, { publishedOnly = false } = {}) => {
  const query = { slug: String(slug) };
  if (publishedOnly) query.published = true;
  const doc = await Gym.findOne(query).lean();
  return doc ? serialize(doc) : null;
};

exports.findById = async (id) => {
  if (!mongoose.isValidObjectId(id)) return null;
  const doc = await Gym.findById(id).lean();
  return doc ? serialize(doc) : null;
};

exports.slugTaken = async (slug, exceptId = null) => {
  const query = { slug };
  if (exceptId && mongoose.isValidObjectId(exceptId)) query._id = { $ne: exceptId };
  return Boolean(await Gym.exists(query));
};

exports.create = async (input) => serialize(await Gym.create(input));

exports.update = async (id, patch) => {
  if (!mongoose.isValidObjectId(id)) return null;
  const doc = await Gym.findByIdAndUpdate(id, { ...patch, updated_at: new Date() }, { new: true, runValidators: true }).lean();
  return doc ? serialize(doc) : null;
};

exports.remove = async (id) => {
  if (mongoose.isValidObjectId(id)) await Gym.findByIdAndDelete(id);
};
