const mongoose = require("mongoose");
const { DEPOSIT_RATE } = require("../config/finance");

const settingsSchema = new mongoose.Schema({
  key: { type: String, default: "site", unique: true },
  maintenance: { type: Boolean, default: false },
  // Share of the price a client pays up front. Copied onto each new project.
  deposit_percent: { type: Number },
  // Net money sitting in the bank that is set aside for future plans (manual, untouched by finance reset).
  bank_balance: { type: Number, default: 0 },
  bank_balance_updated_at: { type: Date, default: null },
  // Non-destructive financial counter reset baseline: dashboard totals count only
  // money in/out created from this timestamp forward, preserving all historical records.
  finance_reset_at: { type: Date, default: null },
  finance_reset_history: [
    {
      _id: false,
      at: { type: Date, default: Date.now },
      note: { type: String, default: "" },
      actor: { type: String, default: "" },
    },
  ],
  updated_at: { type: Date, default: Date.now },
});

const Settings = mongoose.models.Settings || mongoose.model("Settings", settingsSchema);

exports.get = async () => {
  const doc = await Settings.findOne({ key: "site" }).lean();
  return { maintenance: doc ? doc.maintenance : false };
};

exports.setMaintenance = async (value) => {
  const doc = await Settings.findOneAndUpdate(
    { key: "site" },
    { maintenance: Boolean(value), updated_at: new Date() },
    { new: true, upsert: true }
  ).lean();
  return { maintenance: doc.maintenance };
};

const pct = (v, fallback) => (Number.isFinite(v) ? v : fallback);

const shape = (doc) => {
  const deposit_percent = pct(doc?.deposit_percent, DEPOSIT_RATE * 100);
  return {
    deposit_percent,
    deposit_rate: deposit_percent / 100,
    bank_balance: doc?.bank_balance || 0,
    bank_balance_updated_at: doc?.bank_balance_updated_at || null,
    finance_reset_at: doc?.finance_reset_at || null,
    finance_reset_history: doc?.finance_reset_history || [],
  };
};

exports.getFinance = async () => shape(await Settings.findOne({ key: "site" }).lean());

// Throws a plain Error with a readable message when the input is not valid.
exports.setFinance = async (input = {}) => {
  const patch = { updated_at: new Date() };

  if (input.deposit_percent !== undefined) {
    const d = Number(input.deposit_percent);
    if (!Number.isFinite(d) || d < 0 || d > 100) throw new Error("The deposit must be between 0 and 100%.");
    patch.deposit_percent = d;
  }

  if (input.bank_balance !== undefined) {
    const b = Number(String(input.bank_balance).replace(/[,\s]/g, ""));
    if (!Number.isFinite(b) || b < 0) throw new Error("Enter the bank balance as a number.");
    patch.bank_balance = b;
    patch.bank_balance_updated_at = new Date();
  }

  const doc = await Settings.findOneAndUpdate({ key: "site" }, patch, { new: true, upsert: true }).lean();
  return shape(doc);
};

// Non-destructively resets running dashboard financial counters to zero starting now.
// Preserves bank_balance, all clients, all payments, and all expenses in the database.
exports.resetFinance = async ({ note = "", actor = "" } = {}) => {
  const now = new Date();
  const doc = await Settings.findOneAndUpdate(
    { key: "site" },
    {
      $set: { finance_reset_at: now, updated_at: now },
      $push: { finance_reset_history: { at: now, note: String(note || "").trim(), actor: String(actor || "") } },
    },
    { new: true, upsert: true }
  ).lean();
  return shape(doc);
};

exports.clearFinanceReset = async () => {
  const doc = await Settings.findOneAndUpdate(
    { key: "site" },
    { $set: { finance_reset_at: null, updated_at: new Date() } },
    { new: true, upsert: true }
  ).lean();
  return shape(doc);
};
