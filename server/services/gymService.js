const Gym = require("../models/gymModel");
const storage = require("./storageService");

// Validation and clean-up for Gym entries, so the controller stays thin.

const text = (v) => (v === undefined || v === null ? undefined : String(v).trim());

const isHttpUrl = (v) => {
  try {
    const u = new URL(v);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
};

exports.slugify = (value = "") => storage.slugify(value);

const parseTags = (tags) => {
  const list = Array.isArray(tags) ? tags : String(tags || "").split(",");
  return [...new Set(list.map((t) => String(t).trim().toLowerCase().replace(/^#/, "")).filter(Boolean))].slice(0, 12);
};

// Turn request input into a safe patch. Throws an Error with a readable message.
exports.clean = (input, { partial = false } = {}) => {
  const out = {};
  const set = (k, v) => {
    if (v !== undefined) out[k] = v;
  };

  if (!partial || input.track !== undefined) {
    if (!Gym.TRACKS.includes(input.track)) throw new Error("Choose a track: Math or Low-level C.");
    set("track", input.track);
  }
  if (!partial || input.kind !== undefined) {
    if (!Gym.KINDS.includes(input.kind)) throw new Error("Choose what kind of entry this is.");
    set("kind", input.kind);
  }
  const track = out.track || input.track;
  const kind = out.kind || input.kind;
  if (track && kind) {
    if (track === "c" && kind !== "project") throw new Error("A Low-level C entry is a project.");
    if (track === "math" && kind === "project") throw new Error("Math entries are an explorable, note, experiment or book.");
  }

  if (!partial || input.title !== undefined) {
    const title = text(input.title);
    if (!title) throw new Error("Give the entry a title.");
    set("title", title);
  }
  set("summary", text(input.summary));
  set("body", input.body === undefined ? undefined : String(input.body));
  set("cover_url", text(input.cover_url));
  set("author", text(input.author));
  if (input.tags !== undefined) set("tags", parseTags(input.tags));
  if (input.published !== undefined) set("published", Boolean(input.published));
  if (input.featured !== undefined) set("featured", Boolean(input.featured));
  if (input.order !== undefined) set("order", Number(input.order) || 0);

  if (input.book_status !== undefined) {
    if (!Gym.BOOK_STATUS.includes(input.book_status)) throw new Error("Choose a valid reading status.");
    set("book_status", input.book_status);
  }

  if (input.repo_url !== undefined) {
    const repo = text(input.repo_url);
    if (repo && !isHttpUrl(repo)) throw new Error("The repository link must start with https://");
    set("repo_url", repo);
  }

  if (input.demo !== undefined) {
    const type = input.demo?.type || "none";
    if (!Gym.DEMO_TYPES.includes(type)) throw new Error("Choose a valid demo type.");
    const url = text(input.demo?.url) || "";
    if (type !== "none" && !isHttpUrl(url)) throw new Error("A demo needs a link starting with https://");
    set("demo", { type, url: type === "none" ? "" : url, label: text(input.demo?.label) || "" });
  }

  return out;
};

// A readable slug, made unique by adding -2, -3... when it is already used.
exports.uniqueSlug = async (wanted, exceptId = null) => {
  const base = exports.slugify(wanted) || "entry";
  let slug = base;
  let n = 2;
  while (await Gym.slugTaken(slug, exceptId)) slug = `${base}-${n++}`;
  return slug;
};

// Public listings do not need the full write-up.
exports.toCard = ({ body, ...rest }) => rest;
