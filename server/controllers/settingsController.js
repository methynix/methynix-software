const Settings = require("../models/settingsModel");
const audit = require("../services/auditService");
const AppError = require("../utils/appError");
const catchAsync = require("../utils/catchAsync");

exports.status = catchAsync(async (req, res) => {
  const settings = await Settings.get();
  res.status(200).json({ status: "success", maintenance: settings.maintenance });
});

exports.setMaintenance = catchAsync(async (req, res) => {
  const settings = await Settings.setMaintenance(req.body.maintenance);
  await audit.log({
    req,
    actor_type: "admin",
    action: "SITE_MAINTENANCE_TOGGLED",
    entity_type: "settings",
    summary: `Maintenance mode turned ${settings.maintenance ? "ON" : "OFF"}`,
    status: "warning",
    meta: { maintenance: settings.maintenance },
  });
  res.status(200).json({ status: "success", maintenance: settings.maintenance });
});

exports.getFinance = catchAsync(async (req, res) => {
  res.status(200).json({ status: "success", data: await Settings.getFinance() });
});

exports.setFinance = catchAsync(async (req, res, next) => {
  try {
    const data = await Settings.setFinance(req.body);
    await audit.log({
      req,
      actor_type: "admin",
      action: "FINANCE_SETTINGS_UPDATED",
      entity_type: "settings",
      summary: "Updated finance settings (deposit % / bank balance)",
      status: "success",
      meta: { deposit_percent: data.deposit_percent, bank_balance: data.bank_balance },
    });
    res.status(200).json({ status: "success", data });
  } catch (err) {
    next(new AppError(err.message, 400));
  }
});

exports.resetFinance = catchAsync(async (req, res) => {
  const note = String(req.body?.note || "").trim();
  const data = await Settings.resetFinance({ note, actor: req.admin?.email || "" });
  await audit.log({
    req,
    actor_type: "admin",
    action: "FINANCE_RESET",
    entity_type: "settings",
    summary: `Reset running financial counters to zero (bank balance & client/payment history preserved)${note ? ` — ${note}` : ""}`,
    status: "warning",
    meta: { finance_reset_at: data.finance_reset_at, note },
  });
  res.status(200).json({ status: "success", data });
});

exports.clearFinanceReset = catchAsync(async (req, res) => {
  const data = await Settings.clearFinanceReset();
  await audit.log({
    req,
    actor_type: "admin",
    action: "FINANCE_RESET_CLEARED",
    entity_type: "settings",
    summary: "Cleared financial counter reset (restored all-time dashboard totals)",
    status: "warning",
  });
  res.status(200).json({ status: "success", data });
});
