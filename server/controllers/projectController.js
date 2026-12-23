const Project = require("../models/projectModel");
const AppError = require("../utils/appError");
const catchAsync = require("../utils/catchAsync");

const isSafeHttpUrl = (v) => {
  if (!v) return true;
  try {
    const u = new URL(String(v).trim());
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
};

exports.list = catchAsync(async (req, res) => {
  const data = await Project.all();
  res.status(200).json({ status: "success", data });
});

exports.create = catchAsync(async (req, res, next) => {
  if (!req.body.name || !String(req.body.name).trim()) {
    return next(new AppError("Add a project name.", 400));
  }
  if (!isSafeHttpUrl(req.body.url) || !isSafeHttpUrl(req.body.image_url)) {
    return next(new AppError("Links must start with https:// or http://.", 400));
  }
  const data = await Project.create(req.body);
  res.status(201).json({ status: "success", data });
});

exports.update = catchAsync(async (req, res, next) => {
  if (!req.body.name || !String(req.body.name).trim()) {
    return next(new AppError("Add a project name.", 400));
  }
  if (!isSafeHttpUrl(req.body.url) || !isSafeHttpUrl(req.body.image_url)) {
    return next(new AppError("Links must start with https:// or http://.", 400));
  }
  const data = await Project.update(req.params.id, req.body);
  if (!data) return next(new AppError("That project was not found.", 404));
  res.status(200).json({ status: "success", data });
});

exports.remove = catchAsync(async (req, res) => {
  await Project.remove(req.params.id);
  res.status(200).json({ status: "success" });
});
