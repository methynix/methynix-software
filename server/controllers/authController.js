const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
const Admin = require("../models/adminModel");
const LoginLockout = require("../models/loginLockoutModel");
const authMiddleware = require("../middleware/auth");
const audit = require("../services/auditService");
const AppError = require("../utils/appError");
const catchAsync = require("../utils/catchAsync");

// Fixed dummy hash (bcrypt cost 12) used for constant-time comparison when an email is not found.
const DUMMY_HASH = "$2a$12$e8x5a31qB6K.1FkHsujAiuI6p1iI7t9D7c1F0oT0wO4O6/F0w0mOW";
const MAX_PASSWORD_BYTES = 72;
const MIN_NEW_PASSWORD_LENGTH = 12;

const signToken = (admin) =>
  jwt.sign(
    { id: admin.id, email: admin.email, tv: admin.token_version ?? 0 },
    process.env.JWT_SECRET,
    { algorithm: "HS256", expiresIn: process.env.JWT_EXPIRES_IN || "24h" }
  );

const formatWait = (until) => {
  const mins = Math.max(1, Math.ceil((new Date(until).getTime() - Date.now()) / 60000));
  if (mins >= 60) {
    const hrs = Math.floor(mins / 60);
    const rem = mins % 60;
    return rem ? `${hrs}h ${rem}m` : `${hrs} hour${hrs === 1 ? "" : "s"}`;
  }
  return `${mins} minute${mins === 1 ? "" : "s"}`;
};

exports.login = catchAsync(async (req, res, next) => {
  const ip = LoginLockout.normalizeIp(req);
  const { email, password } = req.body;

  // Layer 1: Check persistent IP ban / exponential lockout before processing credentials.
  const gate = await LoginLockout.checkIp(ip);
  if (gate.permanently_banned) {
    await audit.log({
      req,
      actor_type: "public",
      actor_email: typeof email === "string" ? email.trim().toLowerCase() : "",
      action: "AUTH_BANNED_IP_BLOCKED",
      summary: `Blocked login attempt from permanently banned IP ${ip}`,
      status: "fail",
      meta: { ip },
    });
    return next(new AppError("This IP address has been permanently locked due to repeated failed login attempts.", 403));
  }
  if (gate.blocked && gate.locked_until) {
    await audit.log({
      req,
      actor_type: "public",
      actor_email: typeof email === "string" ? email.trim().toLowerCase() : "",
      action: "AUTH_LOCKOUT_BLOCKED",
      summary: `Blocked login attempt during active lockout for IP ${ip}`,
      status: "warning",
      meta: { ip, locked_until: gate.locked_until },
    });
    return next(new AppError(`Too many failed attempts. Account locked for ${formatWait(gate.locked_until)}.`, 423));
  }

  if (!email || !password || typeof email !== "string" || typeof password !== "string") {
    return next(new AppError("Enter your email and password.", 400));
  }

  if (Buffer.byteLength(password, "utf8") > MAX_PASSWORD_BYTES) {
    return next(new AppError("Email or password is incorrect.", 401));
  }

  const normalizedEmail = email.trim().toLowerCase();
  const admin = await Admin.findByEmail(normalizedEmail);

  // Layer 2: Temporary account-level cooldown against distributed multi-IP brute force.
  if (admin?.account_cooldown_until && new Date(admin.account_cooldown_until).getTime() > Date.now()) {
    await audit.log({
      req,
      actor_type: "public",
      actor_email: normalizedEmail,
      action: "AUTH_ACCOUNT_COOLDOWN_BLOCKED",
      summary: `Blocked login during temporary cross-IP cooldown for ${normalizedEmail} from ${ip}`,
      status: "warning",
      meta: { ip, cooldown_until: admin.account_cooldown_until },
    });
    return next(
      new AppError(
        `Too many failed attempts across multiple sources. Try again in ${formatWait(admin.account_cooldown_until)}.`,
        423
      )
    );
  }

  const hashToCompare = admin ? admin.password_hash : DUMMY_HASH;
  const ok = await bcrypt.compare(password, hashToCompare);

  if (!admin || !ok) {
    const [result] = await Promise.all([
      LoginLockout.recordFailure(ip, normalizedEmail),
      admin ? Admin.recordAccountFailure(admin.id) : Promise.resolve(null),
    ]);

    if (result.event === "PERMANENT_BAN" || result.event === "BANNED") {
      await audit.log({
        req,
        actor_type: "public",
        actor_email: normalizedEmail,
        action: "AUTH_IP_BANNED",
        summary: `Permanently banned IP ${ip} after exceeding ${LoginLockout.MAX_LOCKOUTS} lockouts`,
        status: "fail",
        meta: { ip, lockout_count: result.lockout_count },
      });
      return next(new AppError("Too many lockouts. This IP address has been permanently locked.", 403));
    }

    if (result.event === "LOCKED_OUT") {
      await audit.log({
        req,
        actor_type: "public",
        actor_email: normalizedEmail,
        action: "AUTH_LOCKOUT",
        summary: `IP ${ip} locked out (#${result.lockout_count}) for ${result.lockout_minutes} minutes after ${LoginLockout.MAX_ATTEMPTS} failed attempts`,
        status: "warning",
        meta: { ip, lockout_count: result.lockout_count, lockout_minutes: result.lockout_minutes },
      });
      return next(
        new AppError(
          `Too many failed attempts. Locked out for ${result.lockout_minutes} minutes (lockout ${result.lockout_count} of ${LoginLockout.MAX_LOCKOUTS}).`,
          423
        )
      );
    }

    await audit.log({
      req,
      actor_type: "public",
      actor_email: normalizedEmail,
      action: "AUTH_LOGIN_FAILED",
      summary: `Failed login for ${normalizedEmail} from ${ip} (${result.remaining_attempts} attempt(s) left before lockout)`,
      status: "fail",
      meta: { ip, remaining_attempts: result.remaining_attempts, lockout_count: result.lockout_count },
    });
    return next(new AppError("Email or password is incorrect.", 401));
  }

  // Successful login clears prior failed attempts / lockout history.
  await Promise.all([LoginLockout.clearIp(ip), Admin.clearAccountFailures(admin.id)]);

  const token = signToken(admin);

  await audit.log({
    req,
    actor_type: "admin",
    actor_email: admin.email,
    action: "AUTH_LOGIN_SUCCESS",
    summary: `Admin ${admin.email} signed in from ${ip}`,
    status: "success",
    meta: { ip },
  });

  res.status(200).json({
    status: "success",
    token,
    admin: { email: admin.email },
  });
});

exports.logout = catchAsync(async (req, res) => {
  await Admin.bumpTokenVersion(req.admin.id);
  authMiddleware.invalidateAdminCache(req.admin.id);

  await audit.log({
    req,
    actor_type: "admin",
    actor_email: req.admin.email,
    action: "AUTH_LOGOUT",
    summary: `Admin ${req.admin.email} signed out and revoked all active sessions`,
    status: "success",
  });

  res.status(200).json({ status: "success", message: "Signed out and all active sessions revoked." });
});

exports.changePassword = catchAsync(async (req, res, next) => {
  const { currentPassword, newPassword, confirmPassword } = req.body;

  if (!currentPassword || !newPassword) {
    return next(new AppError("Please provide both current and new passwords.", 400));
  }

  if (confirmPassword !== undefined && newPassword !== confirmPassword) {
    return next(new AppError("New passwords do not match.", 400));
  }

  if (typeof newPassword !== "string" || newPassword.length < MIN_NEW_PASSWORD_LENGTH) {
    return next(new AppError(`New password must be at least ${MIN_NEW_PASSWORD_LENGTH} characters long.`, 400));
  }

  if (Buffer.byteLength(newPassword, "utf8") > MAX_PASSWORD_BYTES) {
    return next(new AppError("New password must be 72 bytes or fewer.", 400));
  }

  const admin = await Admin.findById(req.admin.id);
  if (!admin) {
    return next(new AppError("Admin account not found.", 404));
  }

  const isCurrentValid = await bcrypt.compare(currentPassword, admin.password_hash);
  if (!isCurrentValid) {
    await audit.log({
      req,
      actor_type: "admin",
      actor_email: admin.email,
      action: "AUTH_PASSWORD_CHANGE_FAILED",
      summary: `Failed password change attempt by ${admin.email} (wrong current password)`,
      status: "fail",
    });
    return next(new AppError("Current password is incorrect.", 401));
  }

  if (currentPassword === newPassword) {
    return next(new AppError("New password must be different from current password.", 400));
  }

  const newHash = await bcrypt.hash(newPassword, 12);
  // Increments token_version so every previously issued JWT is immediately invalidated.
  const updated = await Admin.updatePassword(admin.id, newHash);
  authMiddleware.invalidateAdminCache(admin.id);

  const token = signToken(updated);

  await audit.log({
    req,
    actor_type: "admin",
    actor_email: admin.email,
    action: "AUTH_PASSWORD_CHANGED",
    summary: `Admin ${admin.email} changed password and revoked all previous sessions`,
    status: "warning",
  });

  res.status(200).json({
    status: "success",
    message: "Password changed successfully. All other sessions have been signed out.",
    token,
  });
});
