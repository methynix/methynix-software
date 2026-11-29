const jwt = require("jsonwebtoken");
const Admin = require("../models/adminModel");
const AppError = require("../utils/appError");

// Every admin request used to cost an extra database round trip just to check
// the admin still exists. Remember a successful check for a minute.
const KNOWN_FOR_MS = 60 * 1000;
const known = new Map(); // id -> { email, until }

module.exports = async (req, res, next) => {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;

  if (!token) {
    return next(new AppError("Please sign in to do that.", 401));
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    if (!decoded || !decoded.id) {
      return next(new AppError("Invalid session token. Please sign in again.", 401));
    }

    const hit = known.get(decoded.id);
    if (hit && hit.until > Date.now()) {
      req.admin = { id: decoded.id, email: hit.email };
      return next();
    }

    const admin = await Admin.findById(decoded.id);
    if (!admin) {
      known.delete(decoded.id);
      return next(new AppError("Admin account no longer exists. Please sign in again.", 401));
    }

    known.set(decoded.id, { email: admin.email, until: Date.now() + KNOWN_FOR_MS });
    req.admin = { id: admin.id, email: admin.email };
    next();
  } catch (err) {
    return next(new AppError("Your session has expired. Please sign in again.", 401));
  }
};
