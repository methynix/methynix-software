const express = require("express");
const rateLimit = require("express-rate-limit");
const { body } = require("express-validator");
const validate = require("../middleware/validate");
const contactController = require("../controllers/contactController");

const router = express.Router();

const contactLimiter = rateLimit({
  max: 6,
  windowMs: 15 * 60 * 1000,
  message: { status: "fail", message: "Too many messages sent. Please wait a little while before trying again." },
});

const noLineBreaks = (v) => !/[\r\n]/.test(String(v || ""));

router.post(
  "/",
  contactLimiter,
  [
    body("name")
      .trim()
      .notEmpty().withMessage("Please tell us your name.")
      .isLength({ max: 80 }).withMessage("Name must be under 80 characters.")
      .custom(noLineBreaks).withMessage("Invalid characters in name."),
    body("email")
      .trim()
      .isEmail().withMessage("Please enter a valid email address.")
      .isLength({ max: 120 }).withMessage("Email is too long."),
    body("phone")
      .optional({ values: "falsy" })
      .trim()
      .isLength({ max: 30 }).withMessage("Phone number is too long.")
      .custom(noLineBreaks).withMessage("Invalid characters in phone."),
    body("need")
      .optional({ values: "falsy" })
      .trim()
      .isLength({ max: 60 }).withMessage("Selection is too long.")
      .custom(noLineBreaks).withMessage("Invalid characters in need."),
    body("message")
      .trim()
      .isLength({ min: 15, max: 2000 }).withMessage("Please keep your message between 15 and 2,000 characters."),
  ],
  validate,
  contactController.submit
);

module.exports = router;
