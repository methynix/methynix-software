const mongoose = require("mongoose");

const ACCOUNT_COOLDOWN_MAX_FAILS = 10;
const ACCOUNT_COOLDOWN_WINDOW_MS = 15 * 60 * 1000;
const ACCOUNT_COOLDOWN_DURATION_MS = 15 * 60 * 1000;

const adminSchema = new mongoose.Schema({
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  password_hash: { type: String, required: true },
  // Incremented on password change & server-side logout to revoke all prior JWTs immediately.
  token_version: { type: Number, default: 0 },
  // Temporary cross-IP cooldown protecting against distributed botnet brute force
  // (never permanent, so external attackers cannot permanently lock out the owner).
  failed_login_count: { type: Number, default: 0 },
  failed_login_window_start: { type: Date, default: null },
  account_cooldown_until: { type: Date, default: null },
  created_at: { type: Date, default: Date.now },
  updated_at: { type: Date, default: Date.now },
});

const Admin = mongoose.models.Admin || mongoose.model("Admin", adminSchema);

const serialize = (doc) => ({
  id: doc._id.toString(),
  email: doc.email,
  password_hash: doc.password_hash,
  token_version: doc.token_version || 0,
  failed_login_count: doc.failed_login_count || 0,
  failed_login_window_start: doc.failed_login_window_start || null,
  account_cooldown_until: doc.account_cooldown_until || null,
});

exports.model = Admin;
exports.ACCOUNT_COOLDOWN_MAX_FAILS = ACCOUNT_COOLDOWN_MAX_FAILS;

exports.findByEmail = async (email) => {
  if (!email || typeof email !== "string") return null;
  const doc = await Admin.findOne({ email: email.trim().toLowerCase() }).lean();
  return doc ? serialize(doc) : null;
};

exports.findById = async (id) => {
  if (!mongoose.isValidObjectId(id)) return null;
  const doc = await Admin.findById(id).lean();
  return doc ? serialize(doc) : null;
};

exports.updatePassword = async (id, passwordHash) => {
  if (!mongoose.isValidObjectId(id)) return null;
  const doc = await Admin.findByIdAndUpdate(
    id,
    {
      $set: { password_hash: passwordHash, updated_at: new Date() },
      $inc: { token_version: 1 },
    },
    { new: true }
  ).lean();
  return doc ? serialize(doc) : null;
};

exports.bumpTokenVersion = async (id) => {
  if (!mongoose.isValidObjectId(id)) return null;
  const doc = await Admin.findByIdAndUpdate(
    id,
    { $inc: { token_version: 1 }, $set: { updated_at: new Date() } },
    { new: true }
  ).lean();
  return doc ? serialize(doc) : null;
};

exports.recordAccountFailure = async (id) => {
  if (!mongoose.isValidObjectId(id)) return null;
  const doc = await Admin.findById(id);
  if (!doc) return null;
  const now = Date.now();
  const winStart = doc.failed_login_window_start ? doc.failed_login_window_start.getTime() : 0;

  if (!winStart || now - winStart > ACCOUNT_COOLDOWN_WINDOW_MS) {
    doc.failed_login_window_start = new Date(now);
    doc.failed_login_count = 1;
  } else {
    doc.failed_login_count = (doc.failed_login_count || 0) + 1;
  }

  let cooledDown = false;
  if (doc.failed_login_count >= ACCOUNT_COOLDOWN_MAX_FAILS) {
    doc.account_cooldown_until = new Date(now + ACCOUNT_COOLDOWN_DURATION_MS);
    doc.failed_login_count = 0;
    doc.failed_login_window_start = null;
    cooledDown = true;
  }

  doc.updated_at = new Date(now);
  await doc.save();
  return { cooledDown, account_cooldown_until: doc.account_cooldown_until };
};

exports.clearAccountFailures = async (id) => {
  if (!mongoose.isValidObjectId(id)) return;
  await Admin.findByIdAndUpdate(id, {
    $set: { failed_login_count: 0, failed_login_window_start: null, account_cooldown_until: null },
  });
};
