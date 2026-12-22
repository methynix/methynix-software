import { Document, Page, View, Text, Image, StyleSheet } from "@react-pdf/renderer";
import { BRANDS } from "../documents/brands";
import { BRAND_LOGOS, DEFAULT_SIGNATURE } from "../documents/pdf/assets";
import { formatTZS, formatDate } from "../documents/format";

const brand = BRANDS.methynix;
const C = {
  navy: "#12303a",
  teal: "#0e7f8f",
  accent: "#14b3c6",
  ink: "#111827",
  muted: "#4b5563",
  faint: "#9ca3af",
  border: "#cbd5e1",
  rowAlt: "#f8fafc",
  tint: "#eef6f8",
  white: "#ffffff",
  danger: "#b91c1c",
  success: "#0f766e",
};

const s = StyleSheet.create({
  page: {
    paddingTop: 58,
    paddingBottom: 52,
    paddingHorizontal: 40,
    fontFamily: "Helvetica",
    fontSize: 9,
    color: C.ink,
    lineHeight: 1.45,
  },
  header: {
    position: "absolute",
    top: 20,
    left: 40,
    right: 40,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    borderBottomWidth: 1,
    borderBottomColor: C.border,
    paddingBottom: 6,
  },
  footer: {
    position: "absolute",
    bottom: 20,
    left: 40,
    right: 40,
    flexDirection: "row",
    justifyContent: "space-between",
    borderTopWidth: 1,
    borderTopColor: C.border,
    paddingTop: 6,
    fontSize: 7.5,
    color: C.muted,
  },
  banner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: C.navy,
    padding: 16,
    borderRadius: 4,
    marginBottom: 14,
  },
  sectionTitle: {
    fontFamily: "Helvetica-Bold",
    fontSize: 11.5,
    color: C.teal,
    borderBottomWidth: 1.2,
    borderBottomColor: C.accent,
    paddingBottom: 3,
    marginTop: 14,
    marginBottom: 8,
  },
  kpiRow: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 10,
  },
  kpiCard: {
    flex: 1,
    borderWidth: 1,
    borderColor: C.border,
    borderTopWidth: 2.5,
    borderTopColor: C.teal,
    backgroundColor: C.white,
    padding: 8,
    borderRadius: 3,
  },
  kpiLabel: { fontSize: 7.5, color: C.muted, textTransform: "uppercase" },
  kpiValue: { fontFamily: "Helvetica-Bold", fontSize: 11.5, color: C.navy, marginTop: 3 },
  kpiHint: { fontSize: 7, color: C.faint, marginTop: 2 },
  table: { borderWidth: 1, borderColor: C.border, borderRadius: 2, marginBottom: 8 },
  trHead: { flexDirection: "row", backgroundColor: C.navy, paddingVertical: 5.5, paddingHorizontal: 7 },
  th: { fontFamily: "Helvetica-Bold", fontSize: 8, color: C.white },
  tr: { flexDirection: "row", borderTopWidth: 1, borderTopColor: C.border, paddingVertical: 5, paddingHorizontal: 7 },
  trAlt: { backgroundColor: C.rowAlt },
  trTotal: { backgroundColor: C.tint },
  td: { fontSize: 8.3 },
  tdBold: { fontFamily: "Helvetica-Bold", fontSize: 8.3 },
  right: { textAlign: "right" },
  callout: {
    backgroundColor: C.tint,
    borderLeftWidth: 3,
    borderLeftColor: C.teal,
    padding: 8,
    marginVertical: 6,
    fontSize: 8.2,
    color: C.navy,
  },
});

const fmtMoney = (n) => `TZS ${formatTZS(Math.round(Number(n) || 0))}`;
const dShort = (d) => (d ? formatDate(String(d).slice(0, 10)) : "—");

export const ReportPDF = ({ report, sections }) => {
  const logo = BRAND_LOGOS.methynix;
  const inc = report.income_statement;
  const pos = report.financial_position;
  const tax = report.tax_summary;
  const cp = report.clients_and_projects;
  const ops = report.operations;

  const periodTitle = `${String(report.period.type || "").toUpperCase()} MANAGEMENT & FINANCIAL REPORT`;

  return (
    <Document title={`Methynix Report — ${report.period.label}`}>
      <Page size="A4" style={s.page}>
        {/* Running Header */}
        <View style={s.header} fixed>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            {logo ? <Image src={logo} style={{ width: 18, height: 18, objectFit: "contain" }} /> : null}
            <Text style={{ fontFamily: "Helvetica-Bold", fontSize: 8, color: C.navy }}>
              METHYNIX SOFTWARE COMPANY // DODOMA, TANZANIA
            </Text>
          </View>
          <Text style={{ fontSize: 7.5, color: C.muted }}>
            {report.period.label}
          </Text>
        </View>

        {/* Executive Banner */}
        <View style={s.banner}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12, flex: 1 }}>
            {logo ? (
              <View style={{ backgroundColor: C.white, borderRadius: 4, padding: 5 }}>
                <Image src={logo} style={{ width: 46, height: 46, objectFit: "contain" }} />
              </View>
            ) : null}
            <View style={{ flex: 1 }}>
              <Text style={{ color: C.accent, fontFamily: "Helvetica-Bold", fontSize: 8.5, letterSpacing: 0.8 }}>
                {periodTitle}
              </Text>
              <Text style={{ color: C.white, fontFamily: "Helvetica-Bold", fontSize: 16, marginTop: 2 }}>
                {brand.legalName}
              </Text>
              <Text style={{ color: "#cbd5e1", fontSize: 8.5, marginTop: 2 }}>
                Period: {report.period.label} ({dShort(report.period.start_date)} – {dShort(report.period.end_date)})
              </Text>
            </View>
          </View>
          <View style={{ alignItems: "flex-end" }}>
            <Text style={{ color: "#cbd5e1", fontSize: 7.5 }}>Reg. No. {brand.registration}</Text>
            <Text style={{ color: "#cbd5e1", fontSize: 7.5, marginTop: 2 }}>Fiscal Year Start: Jan 1</Text>
            <Text style={{ color: "#cbd5e1", fontSize: 7.5, marginTop: 2 }}>Generated: {dShort(report.generated_at)}</Text>
          </View>
        </View>

        {/* 1. Executive KPI Summary */}
        {sections.executive_summary ? (
          <View wrap={false}>
            <Text style={s.sectionTitle}>1. Executive KPI Summary</Text>
            <View style={s.kpiRow}>
              <View style={s.kpiCard}>
                <Text style={s.kpiLabel}>Gross Revenue</Text>
                <Text style={s.kpiValue}>{fmtMoney(inc.gross_revenue)}</Text>
                <Text style={s.kpiHint}>{inc.payment_count} development payment(s)</Text>
              </View>
              <View style={s.kpiCard}>
                <Text style={s.kpiLabel}>Total Expenses</Text>
                <Text style={s.kpiValue}>{fmtMoney(inc.total_expenses)}</Text>
                <Text style={s.kpiHint}>{inc.expense_count} recorded expense(s)</Text>
              </View>
              <View style={s.kpiCard}>
                <Text style={s.kpiLabel}>Net Profit / (Loss)</Text>
                <Text style={[s.kpiValue, { color: inc.net_profit >= 0 ? C.success : C.danger }]}>
                  {fmtMoney(inc.net_profit)}
                </Text>
                <Text style={s.kpiHint}>Net margin: {inc.profit_margin}%</Text>
              </View>
            </View>
            <View style={s.kpiRow}>
              <View style={s.kpiCard}>
                <Text style={s.kpiLabel}>Total Clients</Text>
                <Text style={s.kpiValue}>{cp.total_clients}</Text>
                <Text style={s.kpiHint}>{cp.active_in_progress} active · {cp.in_maintenance} maintenance</Text>
              </View>
              <View style={s.kpiCard}>
                <Text style={s.kpiLabel}>Leads Initiated</Text>
                <Text style={s.kpiValue}>{cp.leads_initiated_in_period}</Text>
                <Text style={s.kpiHint}>{cp.signed_in_period} signed in period</Text>
              </View>
              <View style={s.kpiCard}>
                <Text style={s.kpiLabel}>Finished Projects</Text>
                <Text style={s.kpiValue}>{cp.finished_in_period}</Text>
                <Text style={s.kpiHint}>{cp.completed_all_time} completed all-time</Text>
              </View>
            </View>
          </View>
        ) : null}

        {/* 2. Statement of Profit & Loss (Income Statement) */}
        {sections.income_statement ? (
          <View wrap={false}>
            <Text style={s.sectionTitle}>2. Statement of Profit &amp; Loss (Income Statement)</Text>
            <View style={s.table}>
              <View style={s.trHead}>
                <Text style={[s.th, { flex: 1 }]}>LINE ITEM</Text>
                <Text style={[s.th, s.right, { width: 120 }]}>AMOUNT (TZS)</Text>
              </View>
              <View style={s.tr}>
                <Text style={[s.tdBold, { flex: 1 }]}>Gross Development Revenue</Text>
                <Text style={[s.tdBold, s.right, { width: 120 }]}>{formatTZS(inc.gross_revenue)}</Text>
              </View>
              <View style={[s.tr, s.trAlt]}>
                <Text style={[s.td, { flex: 1 }]}>Less: Operating Expenses (OpEx)</Text>
                <Text style={[s.td, s.right, { width: 120 }]}>({formatTZS(inc.operating_expenses)})</Text>
              </View>
              <View style={s.tr}>
                <Text style={[s.tdBold, { flex: 1 }]}>Operating Profit (Before CapEx)</Text>
                <Text style={[s.tdBold, s.right, { width: 120 }]}>{formatTZS(inc.operating_profit)}</Text>
              </View>
              <View style={[s.tr, s.trAlt]}>
                <Text style={[s.td, { flex: 1 }]}>Less: Capital Expenditures (Company Assets)</Text>
                <Text style={[s.td, s.right, { width: 120 }]}>({formatTZS(inc.capital_expenses)})</Text>
              </View>
              <View style={[s.tr, s.trTotal]}>
                <Text style={[s.tdBold, { flex: 1, color: C.navy }]}>NET PROFIT / (LOSS) FOR PERIOD</Text>
                <Text style={[s.tdBold, s.right, { width: 120, color: inc.net_profit >= 0 ? C.success : C.danger }]}>
                  {formatTZS(inc.net_profit)}
                </Text>
              </View>
              <View style={s.tr}>
                <Text style={[s.td, { flex: 1, color: C.muted }]}>Memo: Client Pass-Through Production Costs (Excluded from Revenue &amp; Expenses)</Text>
                <Text style={[s.td, s.right, { width: 120, color: C.muted }]}>{formatTZS(inc.production_passthrough)}</Text>
              </View>
            </View>
          </View>
        ) : null}

        {/* 3. Statement of Financial Position Snapshot */}
        {sections.financial_position ? (
          <View wrap={false}>
            <Text style={s.sectionTitle}>3. Statement of Financial Position (Tracked Assets Snapshot)</Text>
            <View style={s.table}>
              <View style={s.trHead}>
                <Text style={[s.th, { flex: 1 }]}>ASSET CLASS</Text>
                <Text style={[s.th, s.right, { width: 120 }]}>AMOUNT (TZS)</Text>
              </View>
              <View style={s.tr}>
                <Text style={[s.td, { flex: 1 }]}>Cash &amp; Bank Balance Set Aside (CRDB / Manual)</Text>
                <Text style={[s.td, s.right, { width: 120 }]}>{formatTZS(pos.bank_balance)}</Text>
              </View>
              <View style={[s.tr, s.trAlt]}>
                <Text style={[s.td, { flex: 1 }]}>Accounts Receivable (Unpaid Signed Client Balances)</Text>
                <Text style={[s.td, s.right, { width: 120 }]}>{formatTZS(pos.accounts_receivable)}</Text>
              </View>
              <View style={s.tr}>
                <Text style={[s.td, { flex: 1 }]}>Capitalized Company Assets (Cumulative CapEx)</Text>
                <Text style={[s.td, s.right, { width: 120 }]}>{formatTZS(pos.capital_assets)}</Text>
              </View>
              <View style={[s.tr, s.trTotal]}>
                <Text style={[s.tdBold, { flex: 1, color: C.navy }]}>TOTAL TRACKED ASSETS</Text>
                <Text style={[s.tdBold, s.right, { width: 120, color: C.navy }]}>{formatTZS(pos.total_tracked_assets)}</Text>
              </View>
            </View>
          </View>
        ) : null}

        {/* 4. Tax Assumptions Summary */}
        {sections.tax_summary ? (
          <View wrap={false}>
            <Text style={s.sectionTitle}>4. Tax Readiness &amp; Deductibility Summary</Text>
            <View style={s.table}>
              <View style={s.trHead}>
                <Text style={[s.th, { flex: 1 }]}>TAX BASIS ITEM</Text>
                <Text style={[s.th, s.right, { width: 120 }]}>AMOUNT (TZS)</Text>
              </View>
              <View style={s.tr}>
                <Text style={[s.td, { flex: 1 }]}>Taxable Gross Revenue (Development)</Text>
                <Text style={[s.td, s.right, { width: 120 }]}>{formatTZS(tax.taxable_revenue)}</Text>
              </View>
              <View style={[s.tr, s.trAlt]}>
                <Text style={[s.td, { flex: 1 }]}>Allowable / Tax-Deductible Operating Expenses</Text>
                <Text style={[s.td, s.right, { width: 120 }]}>({formatTZS(tax.deductible_operating_expenses)})</Text>
              </View>
              <View style={s.tr}>
                <Text style={[s.td, { flex: 1 }]}>Non-Deductible Expenses (Excluded)</Text>
                <Text style={[s.td, s.right, { width: 120 }]}>{formatTZS(tax.non_deductible_expenses)}</Text>
              </View>
              <View style={[s.tr, s.trTotal]}>
                <Text style={[s.tdBold, { flex: 1, color: C.navy }]}>ESTIMATED TAXABLE INCOME (PRE-DEPRECIATION)</Text>
                <Text style={[s.tdBold, s.right, { width: 120, color: C.navy }]}>{formatTZS(tax.estimated_taxable_income)}</Text>
              </View>
            </View>
            <Text style={s.callout}>{tax.note}</Text>
          </View>
        ) : null}

        {/* 5. Expense Breakdown */}
        {sections.expense_breakdown ? (
          <View wrap={false}>
            <Text style={s.sectionTitle}>5. Expense Breakdown by Category</Text>
            {report.expense_breakdown.length === 0 ? (
              <Text style={{ color: C.muted, marginBottom: 8 }}>No expenses recorded in this period.</Text>
            ) : (
              <View style={s.table}>
                <View style={s.trHead}>
                  <Text style={[s.th, { flex: 1 }]}>CATEGORY</Text>
                  <Text style={[s.th, { width: 65 }]}>CLASS</Text>
                  <Text style={[s.th, s.right, { width: 45 }]}>COUNT</Text>
                  <Text style={[s.th, s.right, { width: 55 }]}>SHARE</Text>
                  <Text style={[s.th, s.right, { width: 100 }]}>TOTAL (TZS)</Text>
                </View>
                {report.expense_breakdown.map((c, idx) => (
                  <View key={c.key} style={[s.tr, idx % 2 === 1 ? s.trAlt : null]}>
                    <Text style={[s.td, { flex: 1 }]}>{c.label}</Text>
                    <Text style={[s.td, { width: 65, color: C.muted }]}>{c.type === "capital" ? "CapEx" : "OpEx"}</Text>
                    <Text style={[s.td, s.right, { width: 45 }]}>{c.count}</Text>
                    <Text style={[s.td, s.right, { width: 55 }]}>{c.share}%</Text>
                    <Text style={[s.tdBold, s.right, { width: 100 }]}>{formatTZS(c.total)}</Text>
                  </View>
                ))}
              </View>
            )}
          </View>
        ) : null}

        {/* 6. Clients & Projects Activity */}
        {sections.clients_and_projects ? (
          <View>
            <Text style={s.sectionTitle}>6. Client Pipeline &amp; Project Delivery Summary</Text>
            <View style={s.table} wrap={false}>
              <View style={s.trHead}>
                <Text style={[s.th, { flex: 1 }]}>METRIC</Text>
                <Text style={[s.th, s.right, { width: 90 }]}>VALUE</Text>
              </View>
              {[
                ["Total Unique Clients (All-Time)", cp.total_clients],
                ["Total Projects Tracked (Live / Legacy)", `${cp.live_projects} live / ${cp.legacy_projects} legacy`],
                ["New Leads Initiated in Period", cp.leads_initiated_in_period],
                ["Projects Signed / Started in Period", cp.signed_in_period],
                ["Projects Finished (Completed) in Period", cp.finished_in_period],
                ["Projects Lost in Period", cp.lost_in_period],
                ["Currently Active / In Progress", cp.active_in_progress],
                ["Currently Under Maintenance", cp.in_maintenance],
                ["Period Lead-to-Signed Conversion Rate", `${cp.conversion_rate}%`],
                ["Open Quoted Pipeline Value", fmtMoney(cp.quoted_pipeline_value)],
              ].map(([k, v], idx) => (
                <View key={k} style={[s.tr, idx % 2 === 1 ? s.trAlt : null]}>
                  <Text style={[s.td, { flex: 1 }]}>{k}</Text>
                  <Text style={[s.tdBold, s.right, { width: 120 }]}>{String(v)}</Text>
                </View>
              ))}
            </View>

            {cp.initiated_list.length > 0 ? (
              <View wrap={false}>
                <Text style={[s.tdBold, { color: C.navy, marginTop: 6, marginBottom: 4 }]}>Leads &amp; Projects Initiated in Period</Text>
                <View style={s.table}>
                  <View style={s.trHead}>
                    <Text style={[s.th, { flex: 1.3 }]}>PROJECT</Text>
                    <Text style={[s.th, { flex: 1 }]}>CLIENT</Text>
                    <Text style={[s.th, { width: 70 }]}>STATUS</Text>
                    <Text style={[s.th, s.right, { width: 85 }]}>QUOTE (TZS)</Text>
                  </View>
                  {cp.initiated_list.map((p, idx) => (
                    <View key={p.id} style={[s.tr, idx % 2 === 1 ? s.trAlt : null]}>
                      <Text style={[s.td, { flex: 1.3 }]}>{p.name}</Text>
                      <Text style={[s.td, { flex: 1, color: C.muted }]}>{p.client}</Text>
                      <Text style={[s.td, { width: 70 }]}>{p.status.replace(/_/g, " ")}</Text>
                      <Text style={[s.td, s.right, { width: 85 }]}>{formatTZS(p.quote)}</Text>
                    </View>
                  ))}
                </View>
              </View>
            ) : null}

            {cp.finished_list.length > 0 ? (
              <View wrap={false}>
                <Text style={[s.tdBold, { color: C.navy, marginTop: 6, marginBottom: 4 }]}>Projects Finished (Completed) in Period</Text>
                <View style={s.table}>
                  <View style={s.trHead}>
                    <Text style={[s.th, { flex: 1.3 }]}>PROJECT</Text>
                    <Text style={[s.th, { flex: 1 }]}>CLIENT</Text>
                    <Text style={[s.th, { width: 75 }]}>COMPLETED</Text>
                    <Text style={[s.th, s.right, { width: 85 }]}>VALUE (TZS)</Text>
                  </View>
                  {cp.finished_list.map((p, idx) => (
                    <View key={p.id} style={[s.tr, idx % 2 === 1 ? s.trAlt : null]}>
                      <Text style={[s.td, { flex: 1.3 }]}>{p.name}</Text>
                      <Text style={[s.td, { flex: 1, color: C.muted }]}>{p.client}</Text>
                      <Text style={[s.td, { width: 75 }]}>{dShort(p.completed_at)}</Text>
                      <Text style={[s.tdBold, s.right, { width: 85 }]}>{formatTZS(p.quote)}</Text>
                    </View>
                  ))}
                </View>
              </View>
            ) : null}
          </View>
        ) : null}

        {/* 7. Payment Ledger */}
        {sections.payment_ledger ? (
          <View>
            <Text style={s.sectionTitle}>7. Revenue &amp; Payment Ledger ({report.ledgers.payments.length})</Text>
            {report.ledgers.payments.length === 0 ? (
              <Text style={{ color: C.muted, marginBottom: 8 }}>No payments recorded in this period.</Text>
            ) : (
              <View style={s.table}>
                <View style={s.trHead}>
                  <Text style={[s.th, { width: 65 }]}>DATE</Text>
                  <Text style={[s.th, { flex: 1.2 }]}>PROJECT / CLIENT</Text>
                  <Text style={[s.th, { width: 70 }]}>KIND</Text>
                  <Text style={[s.th, { width: 68 }]}>METHOD</Text>
                  <Text style={[s.th, s.right, { width: 85 }]}>AMOUNT (TZS)</Text>
                </View>
                {report.ledgers.payments.map((p, idx) => (
                  <View key={p.id} style={[s.tr, idx % 2 === 1 ? s.trAlt : null]} wrap={false}>
                    <Text style={[s.td, { width: 65 }]}>{dShort(p.date)}</Text>
                    <Text style={[s.td, { flex: 1.2 }]}>{p.project_name} ({p.client_name})</Text>
                    <Text style={[s.td, { width: 70, color: C.muted }]}>{p.kind === "production" ? "pass-through" : p.stage || "revenue"}</Text>
                    <Text style={[s.td, { width: 68, color: C.muted }]}>{p.method || "—"}</Text>
                    <Text style={[s.tdBold, s.right, { width: 85 }]}>{formatTZS(p.amount)}</Text>
                  </View>
                ))}
              </View>
            )}
          </View>
        ) : null}

        {/* 8. Expense Ledger */}
        {sections.expense_ledger ? (
          <View>
            <Text style={s.sectionTitle}>8. Itemized Expense Ledger ({report.ledgers.expenses.length})</Text>
            {report.ledgers.expenses.length === 0 ? (
              <Text style={{ color: C.muted, marginBottom: 8 }}>No expenses recorded in this period.</Text>
            ) : (
              <View style={s.table}>
                <View style={s.trHead}>
                  <Text style={[s.th, { width: 65 }]}>DATE</Text>
                  <Text style={[s.th, { flex: 1.3 }]}>DESCRIPTION</Text>
                  <Text style={[s.th, { width: 85 }]}>CATEGORY</Text>
                  <Text style={[s.th, { width: 45 }]}>TYPE</Text>
                  <Text style={[s.th, s.right, { width: 85 }]}>AMOUNT (TZS)</Text>
                </View>
                {report.ledgers.expenses.map((e, idx) => (
                  <View key={e.id} style={[s.tr, idx % 2 === 1 ? s.trAlt : null]} wrap={false}>
                    <Text style={[s.td, { width: 65 }]}>{dShort(e.date)}</Text>
                    <Text style={[s.td, { flex: 1.3 }]}>{e.title}</Text>
                    <Text style={[s.td, { width: 85, color: C.muted }]}>{e.category.replace(/_/g, " ")}</Text>
                    <Text style={[s.td, { width: 45, color: C.muted }]}>{e.expense_type === "capital" ? "CapEx" : "OpEx"}</Text>
                    <Text style={[s.tdBold, s.right, { width: 85 }]}>{formatTZS(e.amount)}</Text>
                  </View>
                ))}
              </View>
            )}
          </View>
        ) : null}

        {/* 9. Studio & Infrastructure */}
        {sections.operations ? (
          <View wrap={false}>
            <Text style={s.sectionTitle}>9. Internal Operations &amp; Infrastructure</Text>
            <Text style={{ marginBottom: 6 }}>
              Internal Studio Projects: {ops.studio_projects_total} total ({ops.studio_in_progress} in progress, {ops.studio_done} completed) · Tracked Infrastructure Assets: {ops.infrastructure_total}
            </Text>
            {ops.infrastructure_items.length > 0 ? (
              <View style={s.table}>
                <View style={s.trHead}>
                  <Text style={[s.th, { flex: 1.2 }]}>ASSET</Text>
                  <Text style={[s.th, { width: 65 }]}>KIND</Text>
                  <Text style={[s.th, { width: 80 }]}>PROVIDER</Text>
                  <Text style={[s.th, s.right, { width: 80 }]}>COST</Text>
                  <Text style={[s.th, s.right, { width: 70 }]}>EXPIRES</Text>
                </View>
                {ops.infrastructure_items.slice(0, 15).map((i, idx) => (
                  <View key={i.id} style={[s.tr, idx % 2 === 1 ? s.trAlt : null]}>
                    <Text style={[s.td, { flex: 1.2 }]}>{i.name}</Text>
                    <Text style={[s.td, { width: 65, color: C.muted }]}>{i.kind}</Text>
                    <Text style={[s.td, { width: 80, color: C.muted }]}>{i.provider}</Text>
                    <Text style={[s.td, s.right, { width: 80 }]}>{i.cost ? `${i.cost} ${i.currency}` : "—"}</Text>
                    <Text style={[s.td, s.right, { width: 70 }]}>{dShort(i.expires_at)}</Text>
                  </View>
                ))}
              </View>
            ) : null}
          </View>
        ) : null}

        {/* Sign-Off */}
        <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 22 }} wrap={false}>
          <View style={{ width: 220 }}>
            {DEFAULT_SIGNATURE ? (
              <Image src={DEFAULT_SIGNATURE} style={{ height: 34, objectFit: "contain", marginBottom: 2 }} />
            ) : null}
            <View style={{ borderTopWidth: 1, borderTopColor: C.muted, paddingTop: 4 }}>
              <Text style={s.tdBold}>{brand.preparer}</Text>
              <Text style={{ fontSize: 7.8, color: C.muted }}>Founder &amp; Chief Executive Officer, {brand.legalName}</Text>
            </View>
          </View>
          <View style={{ width: 170, justifyContent: "flex-end" }}>
            <View style={{ borderTopWidth: 1, borderTopColor: C.muted, paddingTop: 4 }}>
              <Text style={{ fontSize: 7.8, color: C.muted }}>Official Company Stamp / Date</Text>
            </View>
          </View>
        </View>

        {/* Running Footer with Page Numbers */}
        <View style={s.footer} fixed>
          <Text>{`${brand.website}  |  ${brand.email}  |  ${brand.phone}`}</Text>
          <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} of ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
};
