const jwt = require("jsonwebtoken");
const Admin = require("../models/adminModel");
const AppError = require("../utils/appError");

// Short-lived admin cache (60s) keyed by admin ID, explicitly invalidated on
// password change or logout so revoked JWTs stop working immediately.
const KNOWN_FOR_MS = 60 * 1000;
const known = new Map(); // id -> { email, token_version, until }

const invalidateAdminCache = (id) => {
  if (id) known.delete(String(id));
  else known.clear();
};

const authMiddleware = async (req, res, next) => {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;

  if (!token) {
    return next(new AppError("Please sign in to do that.", 401));
  }

  try {
    // Explicitly pin HS256 to prevent algorithm confusion attacks.
    const decoded = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ["HS256"] });
    if (!decoded || !decoded.id) {
      return next(new AppError("Invalid session token. Please sign in again.", 401));
    }

    const tokenVersion = decoded.tv ?? 0;
    const hit = known.get(decoded.id);
    if (hit && hit.until > Date.now()) {
      if (tokenVersion !== hit.token_version) {
        return next(new AppError("Your session has been revoked. Please sign in again.", 401));
      }
      req.admin = { id: decoded.id, email: hit.email };
      return next();
    }

    const admin = await Admin.findById(decoded.id);
    if (!admin) {
      known.delete(decoded.id);
      return next(new AppError("Admin account no longer exists. Please sign in again.", 401));
    }

    const currentVersion = admin.token_version ?? 0;
    known.set(decoded.id, { email: admin.email, token_version: currentVersion, until: Date.now() + KNOWN_FOR_MS });

    if (tokenVersion !== currentVersion) {
      return next(new AppError("Your session has been revoked. Please sign in again.", 401));
    }

    req.admin = { id: admin.id, email: admin.email };
    next();
  } catch {
    return next(new AppError("Your session has expired. Please sign in again.", 401));
  }
};

authMiddleware.invalidateAdminCache = invalidateAdminCache;
module.exports = authMiddleware;
