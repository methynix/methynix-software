const AuditLog = require("../models/auditLogModel");
const { normalizeIp } = require("../models/loginLockoutModel");

const REDACT_KEYS = new Set(["password", "currentPassword", "newPassword", "confirmPassword", "password_hash", "token", "pdf", "data"]);

const sanitizeMeta = (obj) => {
  if (!obj || typeof obj !== "object") return {};
  const out = {};
  Object.entries(obj).forEach(([k, v]) => {
    if (REDACT_KEYS.has(k)) {
      out[k] = "[redacted]";
    } else if (typeof v === "string" && v.length > 240) {
      out[k] = `${v.slice(0, 240)}…`;
    } else if (typeof v === "number" || typeof v === "boolean" || typeof v === "string") {
      out[k] = v;
    }
  });
  return out;
};

// Never throws into request flow; audit logging should never crash user actions.
exports.log = async ({
  req = null,
  actor_type,
  actor_email,
  action,
  entity_type = "",
  entity_id = "",
  summary = "",
  status = "success",
  meta = {},
}) => {
  try {
    if (req) req._auditLogged = true;
    await AuditLog.create({
      actor_type: actor_type || (req?.admin ? "admin" : "system"),
      actor_email: actor_email || req?.admin?.email || "",
      ip: req ? normalizeIp(req) : "",
      user_agent: req ? String(req.headers?.["user-agent"] || "").slice(0, 200) : "",
      method: req?.method || "",
      path: req?.originalUrl ? String(req.originalUrl).split("?")[0].slice(0, 180) : "",
      action,
      entity_type,
      entity_id: entity_id ? String(entity_id) : "",
      summary: String(summary || "").slice(0, 400),
      status,
      meta: sanitizeMeta(meta),
    });
  } catch (err) {
    console.error("[AUDIT_LOG] Failed to persist log:", err.message);
  }
};

const inferAction = (method, path) => {
  const clean = String(path || "").replace(/^\/api\/v1\/admin\/?/, "").split("?")[0];
  const seg = (clean.split("/")[0] || "admin").toUpperCase().replace(/[^A-Z0-9]+/g, "_");
  const verb = { POST: "CREATED", PATCH: "UPDATED", PUT: "UPDATED", DELETE: "DELETED" }[method] || method;
  return `${seg}_${verb}`;
};

// Automatic middleware for all mutating admin endpoints (POST/PATCH/PUT/DELETE).
exports.adminAuditMiddleware = (req, res, next) => {
  if (!["POST", "PATCH", "PUT", "DELETE"].includes(req.method)) return next();

  res.on("finish", () => {
    if (req._auditLogged) return;
    const ok = res.statusCode < 400;
    const cleanPath = String(req.originalUrl || "").split("?")[0];
    const parts = cleanPath.replace(/^\/api\/v1\/admin\/?/, "").split("/").filter(Boolean);
    const entity_type = parts[0] || "admin";
    const entity_id = parts[1] && parts[1].length >= 12 ? parts[1] : "";

    exports.log({
      req,
      actor_type: "admin",
      action: inferAction(req.method, cleanPath),
      entity_type,
      entity_id,
      summary: `${req.method} ${cleanPath} (${res.statusCode})`,
      status: ok ? "success" : "fail",
      meta: { statusCode: res.statusCode, ...sanitizeMeta(req.body) },
    });
  });

  next();
};
