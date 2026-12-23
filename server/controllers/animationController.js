const Animation = require("../models/animationModel");
const storage = require("../services/storageService");
const AppError = require("../utils/appError");
const catchAsync = require("../utils/catchAsync");

exports.list = catchAsync(async (req, res) => {
  res.status(200).json({ status: "success", data: await Animation.all() });
});

const isSafeHttpUrl = (v) => {
  if (!v) return true;
  try {
    const u = new URL(String(v).trim());
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
};

exports.create = catchAsync(async (req, res, next) => {
  const b = req.body;
  if (!b.title || !String(b.title).trim()) return next(new AppError("Add a title.", 400));
  if (!b.video_url && !b.youtube_url) {
    return next(new AppError("Upload a video or paste a YouTube link.", 400));
  }
  if (!isSafeHttpUrl(b.video_url) || !isSafeHttpUrl(b.youtube_url) || !isSafeHttpUrl(b.thumbnail_url)) {
    return next(new AppError("Links must start with https:// or http://.", 400));
  }
  const data = await Animation.create({ ...b, title: String(b.title).trim() });
  res.status(201).json({ status: "success", data });
});

exports.update = catchAsync(async (req, res, next) => {
  const b = req.body;
  if (!b.title || !String(b.title).trim()) return next(new AppError("Add a title.", 400));
  if (!b.video_url && !b.youtube_url) {
    return next(new AppError("Keep a video or a YouTube link.", 400));
  }
  if (!isSafeHttpUrl(b.video_url) || !isSafeHttpUrl(b.youtube_url) || !isSafeHttpUrl(b.thumbnail_url)) {
    return next(new AppError("Links must start with https:// or http://.", 400));
  }
  const data = await Animation.update(req.params.id, { ...b, title: String(b.title).trim() });
  if (!data) return next(new AppError("That animation was not found.", 404));
  res.status(200).json({ status: "success", data });
});

exports.remove = catchAsync(async (req, res) => {
  await Animation.remove(req.params.id);
  res.status(200).json({ status: "success" });
});

// Videos are too big to pass through the API as base64, so the browser uploads
// them straight to R2 with a short-lived signed URL.
exports.uploadUrl = catchAsync(async (req, res, next) => {
  if (!storage.isConfigured()) return next(new AppError("Cloudflare R2 is not configured.", 400));
  const { filename = "video.mp4", contentType = "video/mp4" } = req.body;
  if (!/^video\//.test(contentType)) return next(new AppError("Choose a video file.", 400));
  const data = await storage.presignPut({ folder: "methynix-website (new)/animation", filename, contentType });
  res.status(200).json({ status: "success", data });
});
