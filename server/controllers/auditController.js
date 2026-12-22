const AuditLog = require("../models/auditLogModel");
const LoginLockout = require("../models/loginLockoutModel");
const audit = require("../services/auditService");
const AppError = require("../utils/appError");
const catchAsync = require("../utils/catchAsync");

exports.listLogs = catchAsync(async (req, res) => {
  const data = await AuditLog.query({
    page: req.query.page,
    limit: req.query.limit,
    action: req.query.action,
    status: req.query.status,
    search: req.query.search,
    from: req.query.from,
    to: req.query.to,
  });
  res.status(200).json({ status: "success", data });
});

exports.listLockouts = catchAsync(async (req, res) => {
  const data = await LoginLockout.all();
  res.status(200).json({ status: "success", data });
});

exports.unbanIp = catchAsync(async (req, res, next) => {
  const removed = await LoginLockout.unbanById(req.params.id);
  if (!removed) return next(new AppError("Lockout record not found.", 404));

  await audit.log({
    req,
    actor_type: "admin",
    action: "AUTH_IP_UNBANNED",
    entity_type: "login_lockout",
    entity_id: removed.id,
    summary: `Unbanned IP ${removed.ip} (previous lockouts: ${removed.lockout_count})`,
    status: "warning",
    meta: { ip: removed.ip, lockout_count: removed.lockout_count, permanently_banned: removed.permanently_banned },
  });

  res.status(200).json({ status: "success", data: removed });
});
