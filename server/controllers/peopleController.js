const Person = require("../models/personModel");
const Message = require("../models/messageModel");
const mail = require("../services/mailService");
const AppError = require("../utils/appError");
const catchAsync = require("../utils/catchAsync");

// ---------------------------------------------------------------- public

exports.subscribe = catchAsync(async (req, res) => {
  // Hidden field real visitors never fill in; bots do. Pretend it worked.
  if (req.body.website) return res.status(201).json({ status: "success", message: "Thanks, you are on the list." });
  const { name, email, source } = req.body;
  const person = await Person.addSubscriber({ name, email, source });
  mail.sendWelcomeSubscriber({ name: person.name, to: person.email }).catch((err) =>
    console.error("Welcome email failed:", err.message)
  );
  res.status(201).json({ status: "success", message: "Thanks, you are on the list." });
});

exports.unsubscribe = catchAsync(async (req, res, next) => {
  const person = await Person.unsubscribe(String(req.body.token || ""));
  if (!person) return next(new AppError("This link is not valid.", 404));
  res.status(200).json({ status: "success", message: "You are unsubscribed." });
});

// ----------------------------------------------------------------- admin

// Earlier contact-form messages are folded in the first time the list is
// opened, so nobody who already wrote to us is missing.
exports.list = catchAsync(async (req, res) => {
  const msgs = await Message.Model.find().sort({ created_at: 1 }).lean();
  for (const m of msgs) {
    await Person.addContact({ name: m.name, email: m.email, phone: m.phone, need: m.need, message: m.message, at: m.created_at });
  }
  res.status(200).json({ status: "success", data: await Person.all() });
});

exports.remove = catchAsync(async (req, res) => {
  await Person.remove(req.params.id);
  res.status(200).json({ status: "success" });
});

exports.count = catchAsync(async (req, res) => {
  const list = await Person.recipients(req.query.audience);
  res.status(200).json({ status: "success", data: { count: list.length } });
});

exports.send = catchAsync(async (req, res, next) => {
  const { audience = "all", subject, message } = req.body;
  if (!subject || !String(subject).trim()) return next(new AppError("Add a subject.", 400));
  if (!message || !String(message).trim()) return next(new AppError("Write the email.", 400));
  const list = await Person.recipients(audience);
  if (list.length === 0) return next(new AppError("There is nobody to send to yet.", 400));
  const result = await mail.sendBulk({ recipients: list, subject: String(subject).trim(), message: String(message) });
  res.status(200).json({ status: "success", data: result });
});
