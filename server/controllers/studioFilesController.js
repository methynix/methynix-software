const StudioProject = require("../models/studioProjectModel");
const storage = require("../services/storageService");
const AppError = require("../utils/appError");
const catchAsync = require("../utils/catchAsync");

const MAX_BYTES = 20 * 1024 * 1024;

const load = async (id, next) => {
  const project = await StudioProject.findById(id);
  if (!project) next(new AppError("That project was not found.", 404));
  return project;
};

// Documents attached to a mother or hobby project (usually 1 to 3).
exports.upload = catchAsync(async (req, res, next) => {
  const project = await load(req.params.id, next);
  if (!project) return;
  if (!storage.isConfigured()) return next(new AppError("Cloudflare R2 is not configured yet.", 400));

  const { filename, content_type, data, kind = "other" } = req.body;
  if (!filename || !data) return next(new AppError("Choose a file to upload.", 400));
  if (!StudioProject.FILE_KINDS.includes(kind)) return next(new AppError("Choose what kind of document this is.", 400));
  const body = Buffer.from(String(data).replace(/^data:[^;]+;base64,/, ""), "base64");
  if (!body.length) return next(new AppError("That file is empty.", 400));
  if (body.length > MAX_BYTES) return next(new AppError("Files must be under 20 MB.", 400));

  const folder = `studio/${storage.slugify(project.name)}-${project.id.slice(-6)}`;
  const key = await storage.private.upload({ folder, filename, body, contentType: content_type });
  const data2 = await StudioProject.addFile(project.id, { key, name: filename, kind, size: body.length, content_type: content_type || "" });
  res.status(201).json({ status: "success", data: data2 });
});

exports.url = catchAsync(async (req, res, next) => {
  const project = await load(req.params.id, next);
  if (!project) return;
  const file = project.files.find((f) => f.id === req.params.fileId);
  if (!file) return next(new AppError("File not found.", 404));
  res.status(200).json({ status: "success", url: await storage.signedUrl(file.key, file.name) });
});

exports.remove = catchAsync(async (req, res, next) => {
  const project = await load(req.params.id, next);
  if (!project) return;
  const file = project.files.find((f) => f.id === req.params.fileId);
  if (!file) return next(new AppError("File not found.", 404));
  if (storage.isConfigured()) await storage.remove(file.key);
  res.status(200).json({ status: "success", data: await StudioProject.removeFile(project.id, file.id) });
});
