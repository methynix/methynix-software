const express = require("express");
const rateLimit = require("express-rate-limit");
const { body } = require("express-validator");
const validate = require("../middleware/validate");
const people = require("../controllers/peopleController");

const router = express.Router();

const limiter = rateLimit({
  max: 8,
  windowMs: 15 * 60 * 1000,
  message: { status: "fail", message: "Too many attempts. Please try again later." },
});

router.post(
  "/subscribe",
  limiter,
  [
    body("name").trim().notEmpty().withMessage("Please tell us your name.").isLength({ max: 80 }),
    body("email").trim().isEmail().withMessage("Please enter a valid email address.").isLength({ max: 120 }),
    body("source").optional({ values: "falsy" }).trim().isLength({ max: 40 }),
  ],
  validate,
  people.subscribe
);

router.post(
  "/unsubscribe",
  limiter,
  [
    body("token")
      .trim()
      .matches(/^[a-f0-9]{36}$/)
      .withMessage("This link is not valid."),
  ],
  validate,
  people.unsubscribe
);

module.exports = router;
