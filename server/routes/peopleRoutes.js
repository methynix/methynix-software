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
    body("email").isEmail().withMessage("Please enter a valid email address."),
  ],
  validate,
  people.subscribe
);
router.post("/unsubscribe", limiter, people.unsubscribe);

module.exports = router;
