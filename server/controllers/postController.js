const Post = require("../models/postModel");
const Person = require("../models/personModel");
const mail = require("../services/mailService");
const AppError = require("../utils/appError");
const catchAsync = require("../utils/catchAsync");

exports.list = catchAsync(async (req, res) => {
  const data = await Post.all();
  res.status(200).json({ status: "success", data });
});

exports.create = catchAsync(async (req, res, next) => {
  if (!req.body.title || !String(req.body.title).trim()) {
    return next(new AppError("Add a post title.", 400));
  }
  if (!req.body.body || !String(req.body.body).trim()) {
    return next(new AppError("Add some text for the post.", 400));
  }
  const data = await Post.create(req.body);
  if (req.body.notify) {
    // Tell everyone who asked for updates. Failures must not undo the post.
    Person.recipients("all")
      .then((list) =>
        list.length
          ? mail.sendBulk({ recipients: list, subject: `New from Methynix: ${data.title}`, message: `${data.title}\n\n${data.body}\n\nSee more at ${mail.siteUrl()}/whats-new` })
          : null
      )
      .catch((err) => console.error("Update email failed:", err.message));
  }
  res.status(201).json({ status: "success", data });
});

exports.update = catchAsync(async (req, res, next) => {
  if (!req.body.title || !String(req.body.title).trim() || !req.body.body || !String(req.body.body).trim()) {
    return next(new AppError("Add a title and some text.", 400));
  }
  const data = await Post.update(req.params.id, req.body);
  if (!data) return next(new AppError("That update was not found.", 404));
  res.status(200).json({ status: "success", data });
});

exports.remove = catchAsync(async (req, res) => {
  await Post.remove(req.params.id);
  res.status(200).json({ status: "success" });
});
