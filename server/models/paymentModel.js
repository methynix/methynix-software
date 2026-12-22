const mongoose = require("mongoose");

// "development" money is Methynix revenue. "production" money (hosting,
// domains, store fees) is passed straight to providers, so it is recorded
// as pass-through and never counted as company revenue.
const KINDS = ["development", "production"];
const STAGES = ["deposit", "balance", "full", "installment"];

const paymentSchema = new mongoose.Schema({
  project_id: { type: String, default: null },
  project_name: { type: String, default: "" },
  client_name: { type: String, default: "" },
  kind: { type: String, enum: KINDS, default: "development" },
  amount: { type: Number, required: true },
  is_deposit: { type: Boolean, default: false },
  stage: { type: String, enum: [...STAGES, ""], default: "" },
  date: { type: Date, default: Date.now },
  method: { type: String, default: "" },
  reference: { type: String, default: "" },
  note: { type: String, default: "" },
  receipt_doc_id: { type: String, default: null },
  created_at: { type: Date, default: Date.now },
});

const Payment = mongoose.models.Payment || mongoose.model("Payment", paymentSchema);

const serialize = (d) => ({
  id: d._id.toString(),
  project_id: d.project_id,
  project_name: d.project_name || "",
  client_name: d.client_name || "",
  kind: d.kind,
  amount: d.amount,
  is_deposit: Boolean(d.is_deposit),
  stage: d.stage || (d.is_deposit ? "deposit" : ""),
  date: d.date,
  method: d.method || "",
  reference: d.reference || "",
  note: d.note || "",
  receipt_doc_id: d.receipt_doc_id,
  created_at: d.created_at,
});

exports.KINDS = KINDS;
exports.STAGES = STAGES;

exports.all = async (filter = {}) => {
  const query = {};
  if (filter.project_id && typeof filter.project_id === "string") query.project_id = filter.project_id;
  const docs = await Payment.find(query).sort({ date: -1, created_at: -1 }).lean();
  return docs.map(serialize);
};

exports.findById = async (id) => {
  if (!mongoose.isValidObjectId(id)) return null;
  const doc = await Payment.findById(id).lean();
  return doc ? serialize(doc) : null;
};

exports.create = async (input) => {
  const kind = KINDS.includes(input.kind) ? input.kind : "development";
  const amount = Math.max(Number(input.amount) || 0, 0);
  const stage = kind === "development" && STAGES.includes(input.stage) ? input.stage : "";
  const doc = await Payment.create({
    project_id: input.project_id || null,
    project_name: input.project_name || "",
    client_name: input.client_name || "",
    kind,
    amount,
    is_deposit: stage ? stage === "deposit" : Boolean(input.is_deposit),
    stage,
    date: input.date || new Date(),
    method: input.method || "",
    reference: input.reference || "",
    note: input.note || "",
  });
  return serialize(doc);
};

exports.update = async (id, input) => {
  if (!mongoose.isValidObjectId(id)) return null;
  const doc = await Payment.findById(id);
  if (!doc) return null;
  ["date", "method", "reference", "note", "is_deposit", "receipt_doc_id"].forEach((k) => {
    if (input[k] !== undefined) doc[k] = input[k];
  });
  if (input.kind !== undefined && KINDS.includes(input.kind)) doc.kind = input.kind;
  if (input.amount !== undefined) doc.amount = Math.max(Number(input.amount) || 0, 0);
  if (input.stage !== undefined && STAGES.includes(input.stage)) {
    doc.stage = input.stage;
    doc.is_deposit = input.stage === "deposit";
  }
  await doc.save();
  return serialize(doc);
};

exports.remove = async (id) => {
  if (!mongoose.isValidObjectId(id)) return null;
  return Payment.findByIdAndDelete(id);
};
