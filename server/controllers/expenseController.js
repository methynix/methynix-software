const Expense = require("../models/expenseModel");
const { EXPENSE_CATEGORIES, EXPENSE_CATEGORY_KEYS, EXPENSE_TYPES } = require("../config/finance");
const AppError = require("../utils/appError");
const catchAsync = require("../utils/catchAsync");

exports.categories = catchAsync(async (req, res) => {
  res.status(200).json({ status: "success", data: EXPENSE_CATEGORIES });
});

exports.list = catchAsync(async (req, res) => {
  const data = await Expense.all({
    category: req.query.category,
    expense_type: req.query.expense_type,
    project_id: req.query.project_id,
  });
  res.status(200).json({ status: "success", data, categories: EXPENSE_CATEGORIES });
});

exports.create = catchAsync(async (req, res, next) => {
  const title = String(req.body.title || "").trim();
  if (!title) return next(new AppError("Enter an expense description/title.", 400));

  const amount = Number(req.body.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    return next(new AppError("Enter a valid positive expense amount.", 400));
  }

  if (req.body.category && !EXPENSE_CATEGORY_KEYS.includes(req.body.category)) {
    return next(new AppError("Choose a valid expense category.", 400));
  }
  if (req.body.expense_type && !EXPENSE_TYPES.includes(req.body.expense_type)) {
    return next(new AppError("Expense type must be 'operating' or 'capital'.", 400));
  }
  if (req.body.date && isNaN(new Date(req.body.date).getTime())) {
    return next(new AppError("Enter a valid expense date.", 400));
  }

  const data = await Expense.create({ ...req.body, title, amount });
  res.status(201).json({ status: "success", data });
});

exports.update = catchAsync(async (req, res, next) => {
  if (req.body.title !== undefined && !String(req.body.title).trim()) {
    return next(new AppError("Expense title cannot be empty.", 400));
  }
  if (req.body.amount !== undefined) {
    const amount = Number(req.body.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      return next(new AppError("Enter a valid positive expense amount.", 400));
    }
    req.body.amount = amount;
  }
  if (req.body.category !== undefined && !EXPENSE_CATEGORY_KEYS.includes(req.body.category)) {
    return next(new AppError("Choose a valid expense category.", 400));
  }
  if (req.body.expense_type !== undefined && !EXPENSE_TYPES.includes(req.body.expense_type)) {
    return next(new AppError("Expense type must be 'operating' or 'capital'.", 400));
  }
  if (req.body.date !== undefined && isNaN(new Date(req.body.date).getTime())) {
    return next(new AppError("Enter a valid expense date.", 400));
  }

  const data = await Expense.update(req.params.id, req.body);
  if (!data) return next(new AppError("Expense not found.", 404));
  res.status(200).json({ status: "success", data });
});

exports.remove = catchAsync(async (req, res, next) => {
  const removed = await Expense.remove(req.params.id);
  if (!removed) return next(new AppError("Expense not found.", 404));
  res.status(200).json({ status: "success" });
});
