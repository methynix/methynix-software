const Message = require("../models/messageModel");
const Person = require("../models/personModel");
const { sendContactEmail } = require("../services/mailService");
const catchAsync = require("../utils/catchAsync");

exports.submit = catchAsync(async (req, res) => {
  // Silent bot honeypot: real visitors never fill hidden `website` field.
  if (req.body.website) {
    return res.status(201).json({
      status: "success",
      message: "Thanks. Your message has been received.",
    });
  }

  const { name, email, phone, need, message } = req.body;

  await Message.create({ name, email, phone, need, message });
  Person.addContact({ name, email, phone, need, message }).catch((err) =>
    console.error("Could not record contact person:", err.message)
  );

  try {
    await sendContactEmail({ name, email, phone, need, message });
  } catch (err) {
    console.error("Email delivery failed:", err.message);
  }

  res.status(201).json({
    status: "success",
    message: "Thanks. Your message has been received.",
  });
});
