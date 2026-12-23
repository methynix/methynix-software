const ClientProject = require("../models/clientProjectModel");
const StudioProject = require("../models/studioProjectModel");
const Infrastructure = require("../models/infrastructureModel");
const Payment = require("../models/paymentModel");
const Expense = require("../models/expenseModel");
const Settings = require("../models/settingsModel");
const storage = require("../services/storageService");
const audit = require("../services/auditService");
const { EXPENSE_CATEGORIES } = require("../config/finance");
const AppError = require("../utils/appError");
const catchAsync = require("../utils/catchAsync");

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

// Fiscal year starts on January 1 every year.
// Supports: monthly (1-12), quarterly (Q1-Q4), termly (Term 1: Jan-Apr, Term 2: May-Aug, Term 3: Sep-Dec), yearly, custom.
const resolvePeriod = ({ period_type = "monthly", year, period, start_date, end_date } = {}) => {
  const now = new Date();
  const y = Number(year) || now.getUTCFullYear();
  if (!Number.isInteger(y) || y < 2000 || y > 2100) {
    throw new Error("Choose a valid year between 2000 and 2100.");
  }

  let start;
  let end;
  let label;

  switch (period_type) {
    case "monthly": {
      const m = Number(period) || now.getUTCMonth() + 1;
      if (!Number.isInteger(m) || m < 1 || m > 12) throw new Error("Choose a valid month (1–12).");
      start = new Date(Date.UTC(y, m - 1, 1, 0, 0, 0, 0));
      end = new Date(Date.UTC(y, m, 0, 23, 59, 59, 999));
      label = `${MONTH_NAMES[m - 1]} ${y}`;
      break;
    }
    case "quarterly": {
      const q = Number(period) || Math.floor(now.getUTCMonth() / 3) + 1;
      if (!Number.isInteger(q) || q < 1 || q > 4) throw new Error("Choose a valid quarter (1–4).");
      const startMonth = (q - 1) * 3;
      start = new Date(Date.UTC(y, startMonth, 1, 0, 0, 0, 0));
      end = new Date(Date.UTC(y, startMonth + 3, 0, 23, 59, 59, 999));
      label = `Q${q} ${y} (${MONTH_NAMES[startMonth].slice(0, 3)} – ${MONTH_NAMES[startMonth + 2].slice(0, 3)})`;
      break;
    }
    case "termly": {
      const t = Number(period) || Math.floor(now.getUTCMonth() / 4) + 1;
      if (!Number.isInteger(t) || t < 1 || t > 3) throw new Error("Choose a valid term (1–3).");
      const startMonth = (t - 1) * 4;
      start = new Date(Date.UTC(y, startMonth, 1, 0, 0, 0, 0));
      end = new Date(Date.UTC(y, startMonth + 4, 0, 23, 59, 59, 999));
      label = `Term ${t} ${y} (${MONTH_NAMES[startMonth].slice(0, 3)} – ${MONTH_NAMES[startMonth + 3].slice(0, 3)})`;
      break;
    }
    case "yearly": {
      start = new Date(Date.UTC(y, 0, 1, 0, 0, 0, 0));
      end = new Date(Date.UTC(y, 11, 31, 23, 59, 59, 999));
      label = `Fiscal Year ${y} (Jan 1 – Dec 31)`;
      break;
    }
    case "custom": {
      if (!start_date || !end_date) throw new Error("Provide both start and end dates for a custom report.");
      start = new Date(`${String(start_date).slice(0, 10)}T00:00:00.000Z`);
      end = new Date(`${String(end_date).slice(0, 10)}T23:59:59.999Z`);
      if (isNaN(start.getTime()) || isNaN(end.getTime()) || start > end) {
        throw new Error("Provide a valid date range where start date is before or equal to end date.");
      }
      label = `${start.toISOString().slice(0, 10)} to ${end.toISOString().slice(0, 10)}`;
      break;
    }
    default:
      throw new Error("Invalid report period type.");
  }

  return { period_type, year: y, period: period ? Number(period) : null, start, end, label };
};

const inRange = (d, start, end) => {
  if (!d) return false;
  const t = new Date(d).getTime();
  return t >= start.getTime() && t <= end.getTime();
};

const sumBy = (rows, fn) => rows.reduce((s, r) => s + (fn(r) || 0), 0);

// Pure aggregation engine (exported for unit testing).
const computeReport = ({ periodInfo, projects, payments, expenses, studio, infrastructure, financeSettings }) => {
  const { start, end } = periodInfo;

  // Period-filtered financial movements
  const periodPayments = payments.filter((p) => inRange(p.date || p.created_at, start, end));
  const periodDevPayments = periodPayments.filter((p) => p.kind === "development");
  const periodPassThrough = periodPayments.filter((p) => p.kind === "production");
  const periodExpenses = expenses.filter((e) => inRange(e.date || e.created_at, start, end));

  const grossRevenue = sumBy(periodDevPayments, (p) => p.amount);
  const passThroughTotal = sumBy(periodPassThrough, (p) => p.amount);
  const operatingExpenses = periodExpenses.filter((e) => e.expense_type !== "capital");
  const capitalExpenses = periodExpenses.filter((e) => e.expense_type === "capital");

  const operatingTotal = sumBy(operatingExpenses, (e) => e.amount);
  const capitalTotal = sumBy(capitalExpenses, (e) => e.amount);
  const totalExpenses = operatingTotal + capitalTotal;
  const operatingProfit = grossRevenue - operatingTotal;
  const netProfit = grossRevenue - totalExpenses;
  const profitMargin = grossRevenue > 0 ? Math.round((netProfit / grossRevenue) * 1000) / 10 : 0;

  // Tax assumptions (Tanzania-oriented accounting foundation)
  const deductibleOperatingExpenses = sumBy(operatingExpenses.filter((e) => e.tax_deductible !== false), (e) => e.amount);
  const nonDeductibleExpenses = sumBy(periodExpenses.filter((e) => e.tax_deductible === false), (e) => e.amount);
  const estimatedTaxableIncome = Math.max(grossRevenue - deductibleOperatingExpenses, 0);

  const expenseBreakdown = EXPENSE_CATEGORIES.map((cat) => {
    const items = periodExpenses.filter((e) => e.category === cat.key);
    const total = sumBy(items, (e) => e.amount);
    return {
      key: cat.key,
      label: cat.label,
      type: cat.defaultType,
      count: items.length,
      total,
      share: totalExpenses > 0 ? Math.round((total / totalExpenses) * 1000) / 10 : 0,
    };
  }).filter((c) => c.total > 0);

  // Cumulative Statement of Financial Position snapshot as of report end date
  const allDevUpToEnd = payments.filter((p) => p.kind === "development" && new Date(p.date || p.created_at) <= end);
  const paidByProject = {};
  allDevUpToEnd.forEach((p) => {
    if (p.project_id) paidByProject[p.project_id] = (paidByProject[p.project_id] || 0) + p.amount;
  });

  const signedStages = ["signed", "deposit_paid", "in_progress", "delivered", "completed", "maintenance"];
  const liveProjects = projects.filter((p) => !p.legacy);
  const accountsReceivable = sumBy(
    liveProjects.filter((p) => signedStages.includes(p.status)),
    (p) => Math.max((p.quote || 0) - (paidByProject[p.id] || 0), 0)
  );
  const cumulativeCapitalAssets = sumBy(
    expenses.filter((e) => e.expense_type === "capital" && new Date(e.date || e.created_at) <= end),
    (e) => e.amount
  );
  const bankBalance = financeSettings?.bank_balance || 0;

  // Client & Pipeline Activity
  const leadsInitiated = liveProjects.filter((p) => inRange(p.created_at, start, end));
  const finishedProjects = liveProjects.filter((p) => p.status === "completed" && inRange(p.completed_at || p.updated_at, start, end));
  const signedInPeriod = liveProjects.filter((p) =>
    (p.status_history || []).some((h) => ["signed", "deposit_paid"].includes(h.status) && inRange(h.at, start, end))
  );
  const lostInPeriod = liveProjects.filter((p) => p.status === "lost" && inRange(p.updated_at, start, end));

  const distinctClients = new Set(
    projects
      .map((p) => (p.client?.email || p.client?.company || p.client?.name || "").trim().toLowerCase())
      .filter(Boolean)
  ).size;

  const pipelineCounts = {};
  ClientProject.STATUSES.forEach((s) => (pipelineCounts[s] = 0));
  liveProjects.forEach((p) => (pipelineCounts[p.status] += 1));

  return {
    generated_at: new Date().toISOString(),
    period: {
      type: periodInfo.period_type,
      year: periodInfo.year,
      period: periodInfo.period,
      label: periodInfo.label,
      start_date: start.toISOString(),
      end_date: end.toISOString(),
      fiscal_year_start: `${periodInfo.year}-01-01`,
    },
    income_statement: {
      gross_revenue: grossRevenue,
      operating_expenses: operatingTotal,
      operating_profit: operatingProfit,
      capital_expenses: capitalTotal,
      total_expenses: totalExpenses,
      net_profit: netProfit,
      profit_margin: profitMargin,
      production_passthrough: passThroughTotal,
      payment_count: periodDevPayments.length,
      expense_count: periodExpenses.length,
    },
    financial_position: {
      bank_balance: bankBalance,
      bank_balance_updated_at: financeSettings?.bank_balance_updated_at || null,
      accounts_receivable: accountsReceivable,
      capital_assets: cumulativeCapitalAssets,
      total_tracked_assets: bankBalance + accountsReceivable + cumulativeCapitalAssets,
    },
    tax_summary: {
      taxable_revenue: grossRevenue,
      deductible_operating_expenses: deductibleOperatingExpenses,
      non_deductible_expenses: nonDeductibleExpenses,
      capital_assets_period: capitalTotal,
      estimated_taxable_income: estimatedTaxableIncome,
      note: "Indicative accounting summary for management planning. Confirm final tax computation with a licensed Tanzanian tax consultant / TRA filing rules.",
    },
    expense_breakdown: expenseBreakdown,
    clients_and_projects: {
      total_clients: distinctClients,
      total_projects_all_time: projects.length,
      live_projects: liveProjects.length,
      legacy_projects: projects.filter((p) => p.legacy).length,
      leads_initiated_in_period: leadsInitiated.length,
      signed_in_period: signedInPeriod.length,
      finished_in_period: finishedProjects.length,
      lost_in_period: lostInPeriod.length,
      active_in_progress: liveProjects.filter((p) => ["signed", "deposit_paid", "in_progress", "delivered"].includes(p.status)).length,
      in_maintenance: liveProjects.filter((p) => p.status === "maintenance").length,
      completed_all_time: liveProjects.filter((p) => p.status === "completed").length,
      conversion_rate: leadsInitiated.length > 0 ? Math.round((signedInPeriod.length / leadsInitiated.length) * 1000) / 10 : 0,
      quoted_pipeline_value: sumBy(
        liveProjects.filter((p) => !["lost", "completed", ...signedStages].includes(p.status)),
        (p) => p.quote
      ),
      pipeline_counts: pipelineCounts,
      initiated_list: leadsInitiated.map((p) => ({
        id: p.id,
        name: p.name,
        client: p.client?.company || p.client?.name || "—",
        brand: p.brand,
        status: p.status,
        quote: p.quote || 0,
        created_at: p.created_at,
      })),
      finished_list: finishedProjects.map((p) => ({
        id: p.id,
        name: p.name,
        client: p.client?.company || p.client?.name || "—",
        brand: p.brand,
        quote: p.quote || 0,
        completed_at: p.completed_at || p.updated_at,
      })),
    },
    ledgers: {
      payments: periodPayments.map((p) => ({
        id: p.id,
        date: p.date,
        project_name: p.project_name || "—",
        client_name: p.client_name || "—",
        kind: p.kind,
        stage: p.stage || "",
        method: p.method || "",
        reference: p.reference || "",
        amount: p.amount,
      })),
      expenses: periodExpenses.map((e) => ({
        id: e.id,
        date: e.date,
        title: e.title,
        category: e.category,
        expense_type: e.expense_type,
        vendor: e.vendor || "—",
        payment_method: e.payment_method || "",
        tax_deductible: e.tax_deductible,
        amount: e.amount,
      })),
    },
    operations: {
      studio_projects_total: studio.length,
      studio_in_progress: studio.filter((s) => s.status === "in_progress").length,
      studio_done: studio.filter((s) => s.status === "done").length,
      infrastructure_total: infrastructure.length,
      infrastructure_items: infrastructure.map((i) => ({
        id: i.id,
        name: i.name,
        kind: i.kind,
        provider: i.provider || "—",
        owner: i.owner || "methynix",
        cost: i.cost || 0,
        currency: i.currency || "USD",
        billing_cycle: i.billing_cycle || "yearly",
        expires_at: i.expires_at,
      })),
    },
  };
};

exports.resolvePeriod = resolvePeriod;
exports.computeReport = computeReport;

exports.generate = catchAsync(async (req, res, next) => {
  let periodInfo;
  try {
    periodInfo = resolvePeriod({
      period_type: req.query.period_type || "monthly",
      year: req.query.year,
      period: req.query.period,
      start_date: req.query.start_date,
      end_date: req.query.end_date,
    });
  } catch (err) {
    return next(new AppError(err.message, 400));
  }

  const [projects, payments, expenses, studio, infrastructure, financeSettings] = await Promise.all([
    ClientProject.all(),
    Payment.all(),
    Expense.all(),
    StudioProject.all(),
    Infrastructure.all(),
    Settings.getFinance(),
  ]);

  const data = computeReport({ periodInfo, projects, payments, expenses, studio, infrastructure, financeSettings });

  await audit.log({
    req,
    actor_type: "admin",
    action: "REPORT_GENERATED",
    entity_type: "report",
    summary: `Generated ${periodInfo.period_type} report for ${periodInfo.label}`,
    meta: { period_type: periodInfo.period_type, label: periodInfo.label },
  });

  res.status(200).json({ status: "success", data });
});

// Archive a generated branded Report PDF to Cloudflare R2 under reports/<year>/<period_type>/
exports.archive = catchAsync(async (req, res, next) => {
  if (!storage.isConfigured()) {
    return res.status(200).json({ status: "success", stored: false });
  }
  const { filename, pdf, year, period_type } = req.body;
  if (!pdf) return next(new AppError("Report PDF payload is missing.", 400));

  const body = Buffer.from(String(pdf).replace(/^data:[^;]+;base64,/, ""), "base64");
  const safeYear = /^\d{4}$/.test(String(year || "")) ? String(year) : String(new Date().getUTCFullYear());
  const safePeriod = storage.slugify(period_type || "custom");
  const folder = `reports/${safeYear}/${safePeriod}`;
  const key = await storage.private.upload({
    folder,
    filename: filename || `Methynix_Report_${safeYear}.pdf`,
    body,
    contentType: "application/pdf",
  });

  await audit.log({
    req,
    actor_type: "admin",
    action: "REPORT_ARCHIVED_R2",
    entity_type: "report",
    summary: `Archived report PDF to Cloudflare R2 (${key})`,
    meta: { key, size: body.length },
  });

  res.status(200).json({ status: "success", stored: true, key });
});
