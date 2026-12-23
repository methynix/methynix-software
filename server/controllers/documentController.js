const DocumentModel = require("../models/documentModel");
const ClientProject = require("../models/clientProjectModel");
const storage = require("../services/storageService");
const audit = require("../services/auditService");
const AppError = require("../utils/appError");
const catchAsync = require("../utils/catchAsync");

const isValidType = (type) => DocumentModel.DOC_TYPES.includes(type);

const TYPE_FOLDERS = {
  proposal: "proposals",
  contract: "contracts",
  technical: "technical_docs",
  invoice: "invoices",
  receipt: "receipts",
};

const decodeBase64 = (value = "") => Buffer.from(String(value).replace(/^data:[^;]+;base64,/, ""), "base64");

exports.list = catchAsync(async (req, res) => {
  const data = await DocumentModel.all({ type: req.query.type });
  res.status(200).json({ status: "success", data });
});

exports.nextNumber = catchAsync(async (req, res, next) => {
  const type = req.query.type;
  if (!isValidType(type)) {
    return next(new AppError("Choose a valid document type.", 400));
  }
  const data = await DocumentModel.nextNumber(type);
  res.status(200).json({ status: "success", data });
});

exports.getOne = catchAsync(async (req, res, next) => {
  const doc = await DocumentModel.findById(req.params.id);
  if (!doc) return next(new AppError("Document not found.", 404));
  res.status(200).json({ status: "success", data: doc });
});

exports.create = catchAsync(async (req, res, next) => {
  const { type } = req.body;
  if (!isValidType(type)) {
    return next(new AppError("Choose a valid document type.", 400));
  }
  const data = await DocumentModel.create(req.body);
  res.status(201).json({ status: "success", data });
});

exports.update = catchAsync(async (req, res, next) => {
  const doc = await DocumentModel.update(req.params.id, req.body);
  if (!doc) return next(new AppError("Document not found.", 404));
  res.status(200).json({ status: "success", data: doc });
});

exports.remove = catchAsync(async (req, res) => {
  await DocumentModel.remove(req.params.id);
  res.status(200).json({ status: "success" });
});

// Archive any generated document (PDF or Word .docx) into Cloudflare R2
// organized cleanly by client and document type.
exports.archive = catchAsync(async (req, res, next) => {
  const doc = await DocumentModel.findById(req.params.id);
  if (!doc) return next(new AppError("Document not found.", 404));
  if (!storage.isConfigured()) {
    return res.status(200).json({ status: "success", stored: false, data: doc });
  }

  const { filename, content_type, data } = req.body;
  if (!data) return next(new AppError("Document file payload is missing.", 400));

  const body = decodeBase64(data);
  const typeFolder = TYPE_FOLDERS[doc.type] || "other";
  let folder;

  if (doc.project_id) {
    const project = await ClientProject.findById(doc.project_id);
    if (project?.storage_folder) {
      folder = `${project.storage_folder}/${typeFolder}`;
    }
  }
  if (!folder) {
    const clientSlug = storage.slugify(doc.client?.name || doc.title || "general");
    folder = `clients/${clientSlug}/${typeFolder}`;
  }

  const safeFilename = filename || `${doc.type}-${doc.number}.pdf`;
  const key = await storage.private.upload({
    folder,
    filename: safeFilename,
    body,
    contentType: content_type || "application/pdf",
  });

  const updated = await DocumentModel.update(doc.id, { r2_key: key, r2_archived_at: new Date() });

  await audit.log({
    req,
    actor_type: "admin",
    action: "DOCUMENT_ARCHIVED_R2",
    entity_type: "document",
    entity_id: doc.id,
    summary: `Archived ${doc.type} ${doc.number} to R2 (${key})`,
    meta: { key, size: body.length, content_type: content_type || "application/pdf" },
  });

  res.status(200).json({ status: "success", stored: true, key, data: updated });
});
