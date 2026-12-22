import { useCallback, useEffect, useState } from "react";
import { reportsApi } from "../../api/adminApi";
import { useUI } from "../../context/UIContext";
import { PageHeader, Card, Stat, Button, Select, Field, Pill, money, fmtDate, toInputDate } from "./ui";

const loadReportPdf = () => import("../../features/reports/renderReport");

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

const QUARTERS = [
  { value: "1", label: "Q1 — Jan, Feb, Mar" },
  { value: "2", label: "Q2 — Apr, May, Jun" },
  { value: "3", label: "Q3 — Jul, Aug, Sep" },
  { value: "4", label: "Q4 — Oct, Nov, Dec" },
];

const TERMS = [
  { value: "1", label: "Term 1 — Jan to Apr" },
  { value: "2", label: "Term 2 — May to Aug" },
  { value: "3", label: "Term 3 — Sep to Dec" },
];

const SECTION_DEFS = [
  { key: "executive_summary", label: "Executive KPI Summary", group: "core" },
  { key: "income_statement", label: "Profit & Loss (Income Statement)", group: "finance" },
  { key: "financial_position", label: "Statement of Financial Position", group: "finance" },
  { key: "tax_summary", label: "Tax Readiness & Deductibility", group: "finance" },
  { key: "expense_breakdown", label: "Expenses by Category", group: "finance" },
  { key: "clients_and_projects", label: "Clients, Leads & Finished Projects", group: "ops" },
  { key: "payment_ledger", label: "Itemized Payment Ledger", group: "finance" },
  { key: "expense_ledger", label: "Itemized Expense Ledger", group: "finance" },
  { key: "operations", label: "Studio Projects & Infrastructure", group: "ops" },
];

const ALL_SECTIONS = Object.fromEntries(SECTION_DEFS.map((s) => [s.key, true]));

export const Reports = () => {
  const { showToast } = useUI();
  const now = new Date();
  const currentYear = now.getFullYear();

  const [periodType, setPeriodType] = useState("monthly");
  const [year, setYear] = useState(String(currentYear));
  const [month, setMonth] = useState(String(now.getMonth() + 1));
  const [quarter, setQuarter] = useState(String(Math.floor(now.getMonth() / 3) + 1));
  const [term, setTerm] = useState(String(Math.floor(now.getMonth() / 4) + 1));
  const [startDate, setStartDate] = useState(`${currentYear}-01-01`);
  const [endDate, setEndDate] = useState(toInputDate(now));
  const [sections, setSections] = useState(ALL_SECTIONS);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(false);
  const [pdfBusy, setPdfBusy] = useState("");

  const years = Array.from({ length: 8 }, (_, i) => String(currentYear - 4 + i));

  const buildParams = useCallback(() => {
    const params = { period_type: periodType, year };
    if (periodType === "monthly") params.period = month;
    else if (periodType === "quarterly") params.period = quarter;
    else if (periodType === "termly") params.period = term;
    else if (periodType === "custom") {
      params.start_date = startDate;
      params.end_date = endDate;
    }
    return params;
  }, [periodType, year, month, quarter, term, startDate, endDate]);

  const generate = useCallback(async () => {
    setLoading(true);
    try {
      const data = await reportsApi.generate(buildParams());
      setReport(data);
    } catch (e) {
      showToast(e.message, "error");
    } finally {
      setLoading(false);
    }
  }, [buildParams, showToast]);

  useEffect(() => {
    let active = true;
    reportsApi
      .generate(buildParams())
      .then((data) => {
        if (active) setReport(data);
      })
      .catch((e) => {
        if (active) showToast(e.message, "error");
      });
    return () => {
      active = false;
    };
  }, [buildParams, showToast]);

  const toggleSection = (key) => setSections((s) => ({ ...s, [key]: !s[key] }));
  const setPreset = (mode) => {
    if (mode === "all") setSections(ALL_SECTIONS);
    else if (mode === "finance") {
      setSections(Object.fromEntries(SECTION_DEFS.map((s) => [s.key, s.group === "core" || s.group === "finance"])));
    } else if (mode === "ops") {
      setSections(Object.fromEntries(SECTION_DEFS.map((s) => [s.key, s.group === "core" || s.group === "ops"])));
    }
  };

  const handlePdf = async (mode) => {
    if (!report) return;
    if (!Object.values(sections).some(Boolean)) {
      return showToast("Select at least one section to include in the PDF.", "error");
    }
    setPdfBusy(mode);
    try {
      const mod = await loadReportPdf();
      if (mode === "preview") {
        await mod.previewReportPdf(report, sections);
        showToast("Opened branded report PDF preview.");
      } else {
        const { blob, filename } = await mod.downloadReportPdf(report, sections);
        let archived = false;
        try {
          const pdfB64 = await mod.blobToBase64(blob);
          const res = await reportsApi.archive({
            filename,
            pdf: pdfB64,
            year: report.period.year,
            period_type: report.period.type,
          });
          archived = Boolean(res.stored);
        } catch {
          archived = false;
        }
        showToast(
          archived
            ? "Branded Methynix PDF report downloaded & archived to Cloudflare R2."
            : "Branded Methynix PDF report downloaded."
        );
      }
    } catch (e) {
      showToast(e.message || "Failed to render PDF report.", "error");
    } finally {
      setPdfBusy("");
    }
  };

  return (
    <>
      <PageHeader
        title="Reports & Statements"
        subtitle="Generate Methynix-branded monthly, quarterly, termly, or yearly management & accounting reports (Fiscal year starts Jan 1)."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="ghost" onClick={() => handlePdf("preview")} disabled={!report || Boolean(pdfBusy)}>
              {pdfBusy === "preview" ? "Building PDF…" : "Preview PDF"}
            </Button>
            <Button onClick={() => handlePdf("download")} disabled={!report || Boolean(pdfBusy)}>
              {pdfBusy === "download" ? "Building PDF…" : "Download Branded PDF"}
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <Card title="1. Reporting period (Fiscal Year: Jan 1 – Dec 31)">
          <div className="space-y-3">
            <Select
              label="Report frequency"
              value={periodType}
              onChange={(e) => setPeriodType(e.target.value)}
              options={[
                { value: "monthly", label: "Monthly report" },
                { value: "quarterly", label: "Quarterly report (Q1–Q4)" },
                { value: "termly", label: "Termly report (3 terms / year)" },
                { value: "yearly", label: "Yearly report (Jan 1 – Dec 31)" },
                { value: "custom", label: "Custom date range" },
              ]}
            />

            {periodType !== "custom" ? (
              <Select label="Fiscal year" value={year} onChange={(e) => setYear(e.target.value)} options={years.map((y) => ({ value: y, label: y }))} />
            ) : null}

            {periodType === "monthly" ? (
              <Select label="Month" value={month} onChange={(e) => setMonth(e.target.value)} options={MONTHS.map((m, i) => ({ value: String(i + 1), label: m }))} />
            ) : null}

            {periodType === "quarterly" ? (
              <Select label="Quarter" value={quarter} onChange={(e) => setQuarter(e.target.value)} options={QUARTERS} />
            ) : null}

            {periodType === "termly" ? (
              <Select label="Term" value={term} onChange={(e) => setTerm(e.target.value)} options={TERMS} />
            ) : null}

            {periodType === "custom" ? (
              <div className="grid grid-cols-2 gap-3">
                <Field label="Start date" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
                <Field label="End date" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
              </div>
            ) : null}

            <Button onClick={generate} disabled={loading} className="w-full">
              {loading ? "Calculating…" : "Refresh report"}
            </Button>
          </div>
        </Card>

        <Card
          title="2. Choose sections to include"
          className="xl:col-span-2"
          actions={
            <div className="flex gap-2 text-xs">
              <button onClick={() => setPreset("all")} className="text-accent hover:underline">All</button>
              <button onClick={() => setPreset("finance")} className="text-dim hover:text-text">Financial only</button>
              <button onClick={() => setPreset("ops")} className="text-dim hover:text-text">Clients &amp; Ops</button>
            </div>
          }
        >
          <p className="text-xs text-dim mb-3">
            Toggle any section below to customize both the live preview and the downloadable Methynix-branded PDF report.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {SECTION_DEFS.map((s) => (
              <label
                key={s.key}
                className={`flex items-center gap-2.5 p-2.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                  sections[s.key] ? "border-accent/40 bg-accent/5 text-text" : "border-line bg-ink/40 text-dim"
                }`}
              >
                <input type="checkbox" checked={Boolean(sections[s.key])} onChange={() => toggleSection(s.key)} />
                <span>{s.label}</span>
              </label>
            ))}
          </div>
        </Card>
      </div>

      {report ? (
        <div className="space-y-4 mt-4">
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <div>
              <h2 className="font-display text-lg font-semibold">{report.period.label}</h2>
              <p className="text-xs text-faint">
                Covering {fmtDate(report.period.start_date)} to {fmtDate(report.period.end_date)} · Uses full historical books
              </p>
            </div>
            <Pill tone="accent">Ready to export as PDF</Pill>
          </div>

          {sections.executive_summary ? (
            <div className="grid grid-cols-2 xl:grid-cols-6 gap-3">
              <Stat label="Gross revenue" value={money(report.income_statement.gross_revenue)} />
              <Stat label="Total expenses" value={money(report.income_statement.total_expenses)} tone="sand" />
              <Stat label="Net profit" value={money(report.income_statement.net_profit)} tone="accent" hint={`Margin ${report.income_statement.profit_margin}%`} />
              <Stat label="Total clients" value={report.clients_and_projects.total_clients} />
              <Stat label="Leads initiated" value={report.clients_and_projects.leads_initiated_in_period} />
              <Stat label="Finished projects" value={report.clients_and_projects.finished_in_period} tone="accent" />
            </div>
          ) : null}

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            {sections.income_statement ? (
              <Card title="Statement of Profit & Loss (Income Statement)">
                <dl className="space-y-2 text-sm">
                  {[
                    ["Gross development revenue", money(report.income_statement.gross_revenue), "text-text font-medium"],
                    ["Operating expenses (OpEx)", `(${money(report.income_statement.operating_expenses)})`, "text-sand"],
                    ["Operating profit", money(report.income_statement.operating_profit), "text-text font-medium"],
                    ["Capital expenditures (Company Assets)", `(${money(report.income_statement.capital_expenses)})`, "text-dim"],
                    ["Net profit / (loss)", money(report.income_statement.net_profit), "text-accent font-semibold text-base"],
                    ["Pass-through production costs (excluded)", money(report.income_statement.production_passthrough), "text-faint text-xs"],
                  ].map(([k, v, cls]) => (
                    <div key={k} className="flex justify-between gap-3 py-1 border-b border-line/60 last:border-0">
                      <dt className="text-dim">{k}</dt>
                      <dd className={`tabular-nums ${cls}`}>{v}</dd>
                    </div>
                  ))}
                </dl>
              </Card>
            ) : null}

            {sections.financial_position ? (
              <Card title="Statement of Financial Position (Assets Snapshot)">
                <dl className="space-y-2 text-sm">
                  {[
                    ["Bank balance set aside (CRDB)", money(report.financial_position.bank_balance), "text-text"],
                    ["Accounts receivable (unpaid signed balances)", money(report.financial_position.accounts_receivable), "text-sand"],
                    ["Capitalized company assets (cumulative CapEx)", money(report.financial_position.capital_assets), "text-text"],
                    ["Total tracked assets", money(report.financial_position.total_tracked_assets), "text-accent font-semibold text-base"],
                  ].map(([k, v, cls]) => (
                    <div key={k} className="flex justify-between gap-3 py-1 border-b border-line/60 last:border-0">
                      <dt className="text-dim">{k}</dt>
                      <dd className={`tabular-nums ${cls}`}>{v}</dd>
                    </div>
                  ))}
                </dl>
              </Card>
            ) : null}
          </div>

          {sections.tax_summary ? (
            <Card title="Tax Readiness & Deductibility Assumptions">
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-sm">
                <div><p className="text-xs text-faint">Taxable Revenue</p><p className="font-semibold tabular-nums mt-1">{money(report.tax_summary.taxable_revenue)}</p></div>
                <div><p className="text-xs text-faint">Deductible OpEx</p><p className="font-semibold tabular-nums text-sand mt-1">{money(report.tax_summary.deductible_operating_expenses)}</p></div>
                <div><p className="text-xs text-faint">Non-Deductible</p><p className="font-semibold tabular-nums text-dim mt-1">{money(report.tax_summary.non_deductible_expenses)}</p></div>
                <div><p className="text-xs text-faint">Est. Taxable Income</p><p className="font-semibold tabular-nums text-accent mt-1">{money(report.tax_summary.estimated_taxable_income)}</p></div>
              </div>
              <p className="text-xs text-faint mt-3">{report.tax_summary.note}</p>
            </Card>
          ) : null}

          {sections.clients_and_projects ? (
            <Card title="Clients, Leads & Project Delivery">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm mb-4">
                <div><p className="text-xs text-faint">Total Unique Clients</p><p className="font-semibold mt-1">{report.clients_and_projects.total_clients}</p></div>
                <div><p className="text-xs text-faint">Leads Initiated</p><p className="font-semibold mt-1">{report.clients_and_projects.leads_initiated_in_period}</p></div>
                <div><p className="text-xs text-faint">Finished Projects</p><p className="font-semibold text-accent mt-1">{report.clients_and_projects.finished_in_period}</p></div>
                <div><p className="text-xs text-faint">Lead → Signed Rate</p><p className="font-semibold mt-1">{report.clients_and_projects.conversion_rate}%</p></div>
              </div>
              {report.clients_and_projects.finished_list.length ? (
                <div className="pt-3 border-t border-line">
                  <p className="text-xs font-medium text-dim mb-2">Finished projects in {report.period.label}</p>
                  <ul className="space-y-1.5 text-sm">
                    {report.clients_and_projects.finished_list.map((p) => (
                      <li key={p.id} className="flex justify-between gap-2">
                        <span>{p.name} <span className="text-xs text-faint">({p.client})</span></span>
                        <span className="tabular-nums text-accent">{money(p.quote)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </Card>
          ) : null}
        </div>
      ) : null}
    </>
  );
};
