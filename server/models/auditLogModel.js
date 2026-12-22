const mongoose = require("mongoose");

const auditLogSchema = new mongoose.Schema({
  actor_type: { type: String, enum: ["admin", "public", "cron", "system"], default: "admin" },
  actor_email: { type: String, default: "" },
  ip: { type: String, default: "" },
  user_agent: { type: String, default: "" },
  method: { type: String, default: "" },
  path: { type: String, default: "" },
  action: { type: String, required: true, index: true },
  entity_type: { type: String, default: "" },
  entity_id: { type: String, default: "" },
  summary: { type: String, default: "" },
  status: { type: String, enum: ["success", "fail", "warning"], default: "success", index: true },
  meta: { type: mongoose.Schema.Types.Mixed, default: {} },
  created_at: { type: Date, default: Date.now, index: true },
});

auditLogSchema.index({ created_at: -1, action: 1 });

const AuditLog = mongoose.models.AuditLog || mongoose.model("AuditLog", auditLogSchema);

const serialize = (d) => ({
  id: d._id.toString(),
  actor_type: d.actor_type,
  actor_email: d.actor_email || "",
  ip: d.ip || "",
  user_agent: d.user_agent || "",
  method: d.method || "",
  path: d.path || "",
  action: d.action,
  entity_type: d.entity_type || "",
  entity_id: d.entity_id || "",
  summary: d.summary || "",
  status: d.status,
  meta: d.meta || {},
  created_at: d.created_at,
});

exports.model = AuditLog;

exports.create = async (entry) => {
  const doc = await AuditLog.create(entry);
  return serialize(doc.toObject());
};

exports.query = async ({ page = 1, limit = 50, action, status, search, from, to } = {}) => {
  const filter = {};
  if (action && typeof action === "string") filter.action = action;
  if (status && ["success", "fail", "warning"].includes(status)) filter.status = status;
  if (from || to) {
    filter.created_at = {};
    if (from && !isNaN(new Date(from).getTime())) filter.created_at.$gte = new Date(from);
    if (to && !isNaN(new Date(to).getTime())) filter.created_at.$lte = new Date(to);
    if (!Object.keys(filter.created_at).length) delete filter.created_at;
  }
  if (search && typeof search === "string" && search.trim()) {
    const safe = search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const rx = new RegExp(safe, "i");
    filter.$or = [{ summary: rx }, { action: rx }, { actor_email: rx }, { ip: rx }, { path: rx }, { entity_type: rx }];
  }

  const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 200);
  const safePage = Math.max(Number(page) || 1, 1);

  const [docs, total] = await Promise.all([
    AuditLog.find(filter)
      .sort({ created_at: -1 })
      .skip((safePage - 1) * safeLimit)
      .limit(safeLimit)
      .lean(),
    AuditLog.countDocuments(filter),
  ]);

  return {
    items: docs.map(serialize),
    total,
    page: safePage,
    limit: safeLimit,
    pages: Math.max(Math.ceil(total / safeLimit), 1),
  };
};
