const mongoose = require("mongoose");

const MAX_ATTEMPTS = 5;
const MAX_LOCKOUTS = 3;
// Exponential lockout durations in minutes: Lockout 1 = 15m, Lockout 2 = 60m, Lockout 3 = 240m (4h)
const BASE_LOCKOUT_MINUTES = 15;
const LOCKOUT_MULTIPLIER = 4;

const loginLockoutSchema = new mongoose.Schema({
  ip: { type: String, required: true, unique: true, index: true },
  failed_attempts: { type: Number, default: 0 },
  lockout_count: { type: Number, default: 0 },
  locked_until: { type: Date, default: null },
  permanently_banned: { type: Boolean, default: false, index: true },
  banned_at: { type: Date, default: null },
  last_email: { type: String, default: "" },
  last_attempt_at: { type: Date, default: Date.now },
  created_at: { type: Date, default: Date.now },
  updated_at: { type: Date, default: Date.now },
});

const LoginLockout = mongoose.models.LoginLockout || mongoose.model("LoginLockout", loginLockoutSchema);

const normalizeIp = (req) => {
  const raw = req?.ip || req?.socket?.remoteAddress || "unknown";
  return String(raw).replace(/^::ffff:/, "").trim() || "unknown";
};

const lockoutMinutesFor = (lockoutNumber) => {
  const n = Math.max(1, Number(lockoutNumber) || 1);
  return BASE_LOCKOUT_MINUTES * Math.pow(LOCKOUT_MULTIPLIER, n - 1);
};

// Pure state transition helper (exported for unit testing).
const evaluateFailure = (current = {}, now = new Date()) => {
  const nowMs = now.getTime();
  const prevLockouts = current.lockout_count || 0;
  const prevFails = current.failed_attempts || 0;

  if (current.permanently_banned) {
    return {
      failed_attempts: prevFails,
      lockout_count: prevLockouts,
      locked_until: null,
      permanently_banned: true,
      banned_at: current.banned_at || now,
      event: "BANNED",
      remaining_attempts: 0,
      lockout_minutes: 0,
    };
  }

  // If the IP has already endured 3 lockouts, any further failed attempt permanently bans it.
  if (prevLockouts >= MAX_LOCKOUTS) {
    return {
      failed_attempts: prevFails + 1,
      lockout_count: prevLockouts + 1,
      locked_until: null,
      permanently_banned: true,
      banned_at: now,
      event: "PERMANENT_BAN",
      remaining_attempts: 0,
      lockout_minutes: 0,
    };
  }

  const nextFails = prevFails + 1;
  if (nextFails >= MAX_ATTEMPTS) {
    const nextLockoutCount = prevLockouts + 1;
    const minutes = lockoutMinutesFor(nextLockoutCount);
    return {
      failed_attempts: 0,
      lockout_count: nextLockoutCount,
      locked_until: new Date(nowMs + minutes * 60 * 1000),
      permanently_banned: false,
      banned_at: null,
      event: "LOCKED_OUT",
      remaining_attempts: 0,
      lockout_minutes: minutes,
    };
  }

  return {
    failed_attempts: nextFails,
    lockout_count: prevLockouts,
    locked_until: null,
    permanently_banned: false,
    banned_at: null,
    event: "FAILED_ATTEMPT",
    remaining_attempts: MAX_ATTEMPTS - nextFails,
    lockout_minutes: 0,
  };
};

const serialize = (d) => ({
  id: d._id.toString(),
  ip: d.ip,
  failed_attempts: d.failed_attempts || 0,
  lockout_count: d.lockout_count || 0,
  locked_until: d.locked_until || null,
  permanently_banned: Boolean(d.permanently_banned),
  banned_at: d.banned_at || null,
  last_email: d.last_email || "",
  last_attempt_at: d.last_attempt_at,
  updated_at: d.updated_at,
});

exports.MAX_ATTEMPTS = MAX_ATTEMPTS;
exports.MAX_LOCKOUTS = MAX_LOCKOUTS;
exports.BASE_LOCKOUT_MINUTES = BASE_LOCKOUT_MINUTES;
exports.LOCKOUT_MULTIPLIER = LOCKOUT_MULTIPLIER;
exports.normalizeIp = normalizeIp;
exports.lockoutMinutesFor = lockoutMinutesFor;
exports.evaluateFailure = evaluateFailure;
exports.model = LoginLockout;

exports.checkIp = async (ip) => {
  const doc = await LoginLockout.findOne({ ip }).lean();
  if (!doc) return { blocked: false, permanently_banned: false, locked_until: null, record: null };

  if (doc.permanently_banned) {
    return { blocked: true, permanently_banned: true, locked_until: null, record: serialize(doc) };
  }
  if (doc.locked_until && new Date(doc.locked_until).getTime() > Date.now()) {
    return { blocked: true, permanently_banned: false, locked_until: doc.locked_until, record: serialize(doc) };
  }
  return { blocked: false, permanently_banned: false, locked_until: null, record: serialize(doc) };
};

exports.recordFailure = async (ip, email = "") => {
  const now = new Date();
  const existing = await LoginLockout.findOne({ ip }).lean();
  const next = evaluateFailure(existing || {}, now);

  await LoginLockout.findOneAndUpdate(
    { ip },
    {
      $set: {
        failed_attempts: next.failed_attempts,
        lockout_count: next.lockout_count,
        locked_until: next.locked_until,
        permanently_banned: next.permanently_banned,
        banned_at: next.banned_at,
        last_email: String(email || "").slice(0, 120),
        last_attempt_at: now,
        updated_at: now,
      },
      $setOnInsert: { created_at: now },
    },
    { upsert: true, new: true }
  );

  return next;
};

exports.clearIp = async (ip) => {
  await LoginLockout.deleteOne({ ip });
};

exports.all = async () => {
  const docs = await LoginLockout.find().sort({ permanently_banned: -1, updated_at: -1 }).lean();
  return docs.map(serialize);
};

exports.unbanById = async (id) => {
  if (!mongoose.isValidObjectId(id)) return null;
  const doc = await LoginLockout.findByIdAndDelete(id).lean();
  return doc ? serialize(doc) : null;
};
