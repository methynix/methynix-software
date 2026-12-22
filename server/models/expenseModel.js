const mongoose = require("mongoose");
const { EXPENSE_CATEGORY_KEYS, EXPENSE_TYPES, getCategoryMeta } = require("../config/finance");

const expenseSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true },
  category: { type: String, enum: EXPENSE_CATEGORY_KEYS, default: "other", index: true },
  // "operating" (OpEx) hits the Income Statement directly;
  // "capital" (CapEx, e.g. laptops/equipment) is tracked as a company asset for Financial Position.
  expense_type: { type: String, enum: EXPENSE_TYPES, default: "operating" },
  amount: { type: Number, required: true, min: 0 },
  date: { type: Date, default: Date.now, index: true },
  vendor: { type: String, default: "", trim: true },
  payment_method: { type: String, default: "", trim: true },
  reference: { type: String, default: "", trim: true },
  project_id: { type: String, default: null },
  tax_deductible: { type: Boolean, default: true },
  note: { type: String, default: "", trim: true },
  created_at: { type: Date, default: Date.now },
  updated_at: { type: Date, default: Date.now },
});

const Expense = mongoose.models.Expense || mongoose.model("Expense", expenseSchema);

const serialize = (d) => ({
  id: d._id.toString(),
  title: d.title,
  category: d.category,
  expense_type: d.expense_type || getCategoryMeta(d.category).defaultType,
  amount: d.amount,
  date: d.date,
  vendor: d.vendor || "",
  payment_method: d.payment_method || "",
  reference: d.reference || "",
  project_id: d.project_id || null,
  tax_deductible: d.tax_deductible !== false,
  note: d.note || "",
  created_at: d.created_at,
  updated_at: d.updated_at,
});

exports.model = Expense;

exports.all = async (filter = {}) => {
  const query = {};
  if (filter.category && EXPENSE_CATEGORY_KEYS.includes(filter.category)) query.category = filter.category;
  if (filter.expense_type && EXPENSE_TYPES.includes(filter.expense_type)) query.expense_type = filter.expense_type;
  if (filter.project_id && typeof filter.project_id === "string") query.project_id = filter.project_id;
  const docs = await Expense.find(query).sort({ date: -1, created_at: -1 }).lean();
  return docs.map(serialize);
};

exports.findById = async (id) => {
  if (!mongoose.isValidObjectId(id)) return null;
  const doc = await Expense.findById(id).lean();
  return doc ? serialize(doc) : null;
};

exports.create = async (input) => {
  const category = EXPENSE_CATEGORY_KEYS.includes(input.category) ? input.category : "other";
  const meta = getCategoryMeta(category);
  const expense_type = EXPENSE_TYPES.includes(input.expense_type) ? input.expense_type : meta.defaultType;
  const doc = await Expense.create({
    title: String(input.title).trim(),
    category,
    expense_type,
    amount: Number(input.amount),
    date: input.date ? new Date(input.date) : new Date(),
    vendor: String(input.vendor || "").trim(),
    payment_method: String(input.payment_method || "").trim(),
    reference: String(input.reference || "").trim(),
    project_id: input.project_id || null,
    tax_deductible: input.tax_deductible !== undefined ? Boolean(input.tax_deductible) : meta.taxDeductible,
    note: String(input.note || "").trim(),
  });
  return serialize(doc.toObject());
};

exports.update = async (id, input) => {
  if (!mongoose.isValidObjectId(id)) return null;
  const patch = { updated_at: new Date() };
  if (input.title !== undefined) patch.title = String(input.title).trim();
  if (input.category !== undefined && EXPENSE_CATEGORY_KEYS.includes(input.category)) patch.category = input.category;
  if (input.expense_type !== undefined && EXPENSE_TYPES.includes(input.expense_type)) patch.expense_type = input.expense_type;
  if (input.amount !== undefined) patch.amount = Number(input.amount);
  if (input.date !== undefined) patch.date = new Date(input.date);
  if (input.vendor !== undefined) patch.vendor = String(input.vendor).trim();
  if (input.payment_method !== undefined) patch.payment_method = String(input.payment_method).trim();
  if (input.reference !== undefined) patch.reference = String(input.reference).trim();
  if (input.project_id !== undefined) patch.project_id = input.project_id || null;
  if (input.tax_deductible !== undefined) patch.tax_deductible = Boolean(input.tax_deductible);
  if (input.note !== undefined) patch.note = String(input.note).trim();

  const doc = await Expense.findByIdAndUpdate(id, patch, { new: true, runValidators: true }).lean();
  return doc ? serialize(doc) : null;
};

exports.remove = async (id) => {
  if (!mongoose.isValidObjectId(id)) return null;
  return Expense.findByIdAndDelete(id);
};
