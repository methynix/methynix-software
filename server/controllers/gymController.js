const Gym = require("../models/gymModel");
const gym = require("../services/gymService");
const storage = require("../services/storageService");
const AppError = require("../utils/appError");
const catchAsync = require("../utils/catchAsync");

// ---------------------------------------------------------------- public

exports.list = catchAsync(async (req, res) => {
  const entries = await Gym.all({ publishedOnly: true });
  res.status(200).json({ status: "success", data: entries.map(gym.toCard) });
});

exports.getOne = catchAsync(async (req, res, next) => {
  const entry = await Gym.findBySlug(req.params.slug, { publishedOnly: true });
  if (!entry) return next(new AppError("That entry was not found.", 404));
  res.status(200).json({ status: "success", data: entry });
});

// ----------------------------------------------------------------- admin

exports.adminList = catchAsync(async (req, res) => {
  res.status(200).json({ status: "success", data: await Gym.all() });
});

exports.create = catchAsync(async (req, res, next) => {
  let clean;
  try {
    clean = gym.clean(req.body);
  } catch (err) {
    return next(new AppError(err.message, 400));
  }
  clean.slug = await gym.uniqueSlug(req.body.slug || clean.title);
  const data = await Gym.create(clean);
  res.status(201).json({ status: "success", data });
});

exports.update = catchAsync(async (req, res, next) => {
  const existing = await Gym.findById(req.params.id);
  if (!existing) return next(new AppError("That entry was not found.", 404));
  let clean;
  try {
    // Track and kind are checked together, so send both when changing either.
    clean = gym.clean({ track: existing.track, kind: existing.kind, ...req.body }, { partial: true });
  } catch (err) {
    return next(new AppError(err.message, 400));
  }
  if (req.body.slug !== undefined && req.body.slug !== existing.slug) {
    clean.slug = await gym.uniqueSlug(req.body.slug, existing.id);
  }
  const data = await Gym.update(existing.id, clean);
  res.status(200).json({ status: "success", data });
});

exports.remove = catchAsync(async (req, res) => {
  await Gym.remove(req.params.id);
  res.status(200).json({ status: "success" });
});

// Demo builds (an Emscripten .html/.js/.wasm/.data set) are stored in the
// public bucket under gym/<entry-slug>/ so the browser can load them. The
// returned URL is what the entry's embed demo points at.
const DEMO_TYPES = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".wasm": "application/wasm",
  ".data": "application/octet-stream",
  ".json": "application/json",
  ".css": "text/css",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
};

exports.uploadDemoFile = catchAsync(async (req, res, next) => {
  if (!storage.isConfigured()) return next(new AppError("Cloudflare R2 is not configured yet.", 400));
  const { slug, filename, data } = req.body;
  if (!slug || !filename || !data) return next(new AppError("Choose a file and the entry it belongs to.", 400));
  const ext = String(filename).toLowerCase().match(/\.[a-z0-9]+$/)?.[0];
  if (!ext || !DEMO_TYPES[ext]) return next(new AppError(`Files of type ${ext || "unknown"} are not allowed for demos.`, 400));

  const body = Buffer.from(String(data).replace(/^data:[^;]+;base64,/, ""), "base64");
  if (!body.length) return next(new AppError("That file is empty.", 400));
  if (body.length > 25 * 1024 * 1024) return next(new AppError("Demo files must be under 25 MB.", 400));

  // Keep the file's own name so the page can find its sibling files.
  const key = await storage.uploadExact({
    key: `gym/${gym.slugify(slug)}/${String(filename).replace(/[^\w.\-]+/g, "_")}`,
    body,
    contentType: DEMO_TYPES[ext],
  });
  res.status(201).json({ status: "success", data: { key, url: storage.publicUrl(key), size: body.length } });
});
