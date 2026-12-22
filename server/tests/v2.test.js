const test = require("node:test");
const assert = require("node:assert/strict");
const rules = require("../services/projectRules");
const finance = require("../config/finance");
const Lockout = require("../models/loginLockoutModel");
const { resolvePeriod, computeReport } = require("../controllers/reportController");

// -------------------- 1. Business Rules & QA-01 --------------------
test("BR-01 & BR-02: stageBlocker blocks completion when balance > 0 (including simultaneous quote increase)", () => {
  const project = {
    status: "in_progress",
    quote: 500000,
    deposit_percent: 40,
    legacy: false,
    files: [{ category: "proposal" }, { category: "contract" }],
  };
  const payments = [{ kind: "development", amount: 200000, stage: "deposit" }];
  const r = rules.readiness(project, payments);

  assert.equal(r.deposit_paid, true);
  assert.equal(r.balance, 300000);
  assert.match(rules.stageBlocker(project, "completed", r), /still unpaid/i);

  // Full payment allows completion
  const paidAll = [...payments, { kind: "development", amount: 300000, stage: "balance" }];
  const rPaid = rules.readiness(project, paidAll);
  assert.equal(rPaid.balance, 0);
  assert.equal(rules.stageBlocker(project, "completed", rPaid), null);

  // QA-01 regression: raising quote in same PATCH recomputes readiness with new quote
  const raised = { ...project, quote: 800000 };
  const rRaised = rules.readiness(raised, paidAll);
  assert.equal(rRaised.balance, 300000);
  assert.match(rules.stageBlocker(raised, "completed", rRaised), /still unpaid/i);
});

test("BR-01: docBlocker enforces proposal -> contract -> signed_contract / technical_doc", () => {
  const empty = rules.readiness({ files: [] }, []);
  assert.ok(rules.docBlocker("contract", empty));
  assert.ok(rules.docBlocker("signed_contract", empty));
  assert.ok(rules.docBlocker("technical_doc", empty));
  assert.equal(rules.docBlocker("proposal", empty), null);
  assert.equal(rules.docBlocker("invoice", empty), null);
});

// -------------------- 2. Finance Split Removal & Taxonomy --------------------
test("Finance config removed 50/10/40 split logic and provides accounting expense categories", () => {
  assert.equal(finance.SPLIT, undefined);
  assert.equal(finance.allocate, undefined);
  assert.equal(finance.DEPOSIT_RATE, 0.4);
  assert.ok(finance.EXPENSE_CATEGORY_KEYS.includes("infrastructure"));
  assert.ok(finance.EXPENSE_CATEGORY_KEYS.includes("domain"));
  assert.ok(finance.EXPENSE_CATEGORY_KEYS.includes("hosting"));
  assert.ok(finance.EXPENSE_CATEGORY_KEYS.includes("company_assets"));
  assert.ok(finance.EXPENSE_CATEGORY_KEYS.includes("maintenance"));
  assert.equal(finance.getCategoryMeta("company_assets").defaultType, "capital");
  assert.equal(finance.getCategoryMeta("hosting").defaultType, "operating");
});

// -------------------- 3. Exponential Lockout & Permanent IP Ban --------------------
test("Security: 5 failures trigger exponential lockouts (15m -> 60m -> 240m) and permanent IP ban after 3 lockouts", () => {
  let state = { failed_attempts: 0, lockout_count: 0, locked_until: null, permanently_banned: false };
  const now = new Date("2026-12-22T10:00:00.000Z");

  // Lockout #1 after 5 failures -> 15 minutes
  for (let i = 1; i <= 4; i++) {
    state = Lockout.evaluateFailure(state, now);
    assert.equal(state.event, "FAILED_ATTEMPT");
    assert.equal(state.remaining_attempts, 5 - i);
  }
  state = Lockout.evaluateFailure(state, now);
  assert.equal(state.event, "LOCKED_OUT");
  assert.equal(state.lockout_count, 1);
  assert.equal(state.lockout_minutes, 15);
  assert.equal(state.permanently_banned, false);

  // Lockout #2 after 5 more failures -> 60 minutes (4x)
  for (let i = 1; i <= 4; i++) state = Lockout.evaluateFailure(state, now);
  state = Lockout.evaluateFailure(state, now);
  assert.equal(state.event, "LOCKED_OUT");
  assert.equal(state.lockout_count, 2);
  assert.equal(state.lockout_minutes, 60);
  assert.equal(state.permanently_banned, false);

  // Lockout #3 after 5 more failures -> 240 minutes (4 hours)
  for (let i = 1; i <= 4; i++) state = Lockout.evaluateFailure(state, now);
  state = Lockout.evaluateFailure(state, now);
  assert.equal(state.event, "LOCKED_OUT");
  assert.equal(state.lockout_count, 3);
  assert.equal(state.lockout_minutes, 240);
  assert.equal(state.permanently_banned, false);

  // After 3 lockouts, next failure permanently bans the IP forever
  state = Lockout.evaluateFailure(state, now);
  assert.equal(state.event, "PERMANENT_BAN");
  assert.equal(state.permanently_banned, true);
  assert.ok(state.banned_at);
});

// -------------------- 4. Reports Engine (Jan 1 Fiscal Year) --------------------
test("Reports: resolves monthly, quarterly, termly (3 terms/yr), and yearly periods starting Jan 1", () => {
  const m = resolvePeriod({ period_type: "monthly", year: 2026, period: 2 });
  assert.equal(m.start.toISOString().slice(0, 10), "2026-02-01");
  assert.equal(m.end.toISOString().slice(0, 10), "2026-02-28");

  const q = resolvePeriod({ period_type: "quarterly", year: 2026, period: 2 });
  assert.equal(q.start.toISOString().slice(0, 10), "2026-04-01");
  assert.equal(q.end.toISOString().slice(0, 10), "2026-06-30");

  const t1 = resolvePeriod({ period_type: "termly", year: 2026, period: 1 });
  assert.equal(t1.start.toISOString().slice(0, 10), "2026-01-01");
  assert.equal(t1.end.toISOString().slice(0, 10), "2026-04-30");

  const t3 = resolvePeriod({ period_type: "termly", year: 2026, period: 3 });
  assert.equal(t3.start.toISOString().slice(0, 10), "2026-09-01");
  assert.equal(t3.end.toISOString().slice(0, 10), "2026-12-31");

  const y = resolvePeriod({ period_type: "yearly", year: 2026 });
  assert.equal(y.start.toISOString().slice(0, 10), "2026-01-01");
  assert.equal(y.end.toISOString().slice(0, 10), "2026-12-31");
});

test("Reports: computes accurate P&L, Financial Position, Tax Summary, and Client Activity", () => {
  const periodInfo = resolvePeriod({ period_type: "yearly", year: 2026 });
  const report = computeReport({
    periodInfo,
    projects: [
      {
        id: "p1",
        name: "CaloMX",
        brand: "methynix",
        status: "completed",
        quote: 2000000,
        legacy: false,
        client: { name: "Asha", email: "asha@example.com" },
        created_at: "2026-02-10T08:00:00Z",
        completed_at: "2026-05-20T08:00:00Z",
        status_history: [{ status: "signed", at: "2026-02-15T08:00:00Z" }],
      },
      {
        id: "p2",
        name: "Alpha POS",
        brand: "kaspa",
        status: "in_progress",
        quote: 1500000,
        legacy: false,
        client: { name: "Juma", email: "juma@example.com" },
        created_at: "2026-06-01T08:00:00Z",
        status_history: [{ status: "signed", at: "2026-06-05T08:00:00Z" }],
      },
    ],
    payments: [
      { id: "pay1", project_id: "p1", kind: "development", amount: 2000000, date: "2026-03-01T00:00:00Z" },
      { id: "pay2", project_id: "p2", kind: "development", amount: 600000, date: "2026-06-10T00:00:00Z" },
      { id: "pay3", project_id: "p2", kind: "production", amount: 150000, date: "2026-06-11T00:00:00Z" },
    ],
    expenses: [
      { id: "e1", title: "Cloud VPS", category: "hosting", expense_type: "operating", amount: 300000, tax_deductible: true, date: "2026-04-01T00:00:00Z" },
      { id: "e2", title: "Workstation Laptop", category: "company_assets", expense_type: "capital", amount: 1200000, tax_deductible: true, date: "2026-07-01T00:00:00Z" },
    ],
    studio: [{ id: "s1", name: "NerdDB", status: "in_progress" }],
    infrastructure: [{ id: "i1", name: "methynix.com", kind: "domain", cost: 12, currency: "USD" }],
    financeSettings: { bank_balance: 5000000 },
  });

  assert.equal(report.income_statement.gross_revenue, 2600000);
  assert.equal(report.income_statement.operating_expenses, 300000);
  assert.equal(report.income_statement.capital_expenses, 1200000);
  assert.equal(report.income_statement.total_expenses, 1500000);
  assert.equal(report.income_statement.operating_profit, 2300000);
  assert.equal(report.income_statement.net_profit, 1100000);
  assert.equal(report.income_statement.production_passthrough, 150000);

  assert.equal(report.financial_position.bank_balance, 5000000);
  assert.equal(report.financial_position.accounts_receivable, 900000);
  assert.equal(report.financial_position.capital_assets, 1200000);
  assert.equal(report.financial_position.total_tracked_assets, 7100000);

  assert.equal(report.tax_summary.estimated_taxable_income, 2300000);

  assert.equal(report.clients_and_projects.total_clients, 2);
  assert.equal(report.clients_and_projects.leads_initiated_in_period, 2);
  assert.equal(report.clients_and_projects.finished_in_period, 1);
});
