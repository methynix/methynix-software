import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { overviewApi, paymentsApi, expensesApi, clientsApi, settingsApi } from "../../api/adminApi";
import { useUI } from "../../context/UIContext";
import { SkeletonFinance } from "../../components/ui/Skeleton";
import { PageHeader, Card, Stat, Button, Dialog, Field, Select, Pill, money, fmtDate, toInputDate } from "./ui";
import { RevenueChart } from "./Overview";

const blankPayment = () => ({
  project_id: "",
  kind: "development",
  stage: "",
  amount: "",
  date: toInputDate(new Date()),
  method: "Mobile money",
  reference: "",
  note: "",
  client_name: "",
});

const blankExpense = () => ({
  id: null,
  title: "",
  category: "hosting",
  expense_type: "operating",
  amount: "",
  date: toInputDate(new Date()),
  vendor: "",
  payment_method: "Mastercard",
  reference: "",
  tax_deductible: true,
  note: "",
});

export const Finance = () => {
  const { showToast } = useUI();
  const [summary, setSummary] = useState(null);
  const [payments, setPayments] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [categories, setCategories] = useState([]);
  const [projects, setProjects] = useState([]);
  const [payFilter, setPayFilter] = useState("all");
  const [expFilter, setExpFilter] = useState("all");
  const [payForm, setPayForm] = useState(null);
  const [expForm, setExpForm] = useState(null);
  const [resetOpen, setResetOpen] = useState(false);
  const [resetNote, setResetNote] = useState("");
  const [busy, setBusy] = useState("");

  const load = useCallback(() => {
    Promise.all([overviewApi.get(), paymentsApi.list(), expensesApi.list(), expensesApi.categories(), clientsApi.list()])
      .then(([s, p, e, cats, c]) => {
        setSummary(s);
        setPayments(p);
        setExpenses(e);
        setCategories(cats);
        setProjects(c);
      })
      .catch((e) => showToast(e.message, "error"));
  }, [showToast]);

  useEffect(() => { load(); }, [load]);

  const catLabel = useCallback(
    (key) => categories.find((c) => c.key === key)?.label || key.replace(/_/g, " "),
    [categories]
  );

  const shownPayments = useMemo(() => payments.filter((p) => payFilter === "all" || p.kind === payFilter), [payments, payFilter]);
  const shownExpenses = useMemo(
    () => expenses.filter((e) => expFilter === "all" || e.category === expFilter || e.expense_type === expFilter),
    [expenses, expFilter]
  );

  const savePayment = async () => {
    setBusy("payment");
    try {
      const saved = await paymentsApi.create({
        ...payForm,
        project_id: payForm.project_id || null,
        amount: Number(String(payForm.amount).replace(/[,\s]/g, "")),
      });
      setPayForm(null);
      load();
      showToast(saved.note || "Payment recorded.");
    } catch (e) {
      showToast(e.message, "error");
    } finally {
      setBusy("");
    }
  };

  const removePayment = async (p) => {
    if (!window.confirm(`Delete the ${money(p.amount)} payment?`)) return;
    await paymentsApi.remove(p.id);
    load();
    showToast("Payment deleted.");
  };

  const saveExpense = async () => {
    setBusy("expense");
    try {
      const payload = {
        ...expForm,
        amount: Number(String(expForm.amount).replace(/[,\s]/g, "")),
      };
      if (expForm.id) {
        await expensesApi.update(expForm.id, payload);
        showToast("Expense updated.");
      } else {
        await expensesApi.create(payload);
        showToast("Expense recorded and deducted from revenue.");
      }
      setExpForm(null);
      load();
    } catch (e) {
      showToast(e.message, "error");
    } finally {
      setBusy("");
    }
  };

  const removeExpense = async (e) => {
    if (!window.confirm(`Delete expense "${e.title}" (${money(e.amount)})?`)) return;
    await expensesApi.remove(e.id);
    load();
    showToast("Expense deleted.");
  };

  const confirmReset = async () => {
    setBusy("reset");
    try {
      await settingsApi.resetFinance(resetNote);
      setResetOpen(false);
      setResetNote("");
      load();
      showToast("Financial counters reset to TZS 0 starting today. Bank balance & client records preserved.");
    } catch (e) {
      showToast(e.message, "error");
    } finally {
      setBusy("");
    }
  };

  if (!summary) return <SkeletonFinance />;
  const t = summary.totals;
  const billed = projects.filter((p) => !p.legacy && p.quote && !["lost", "lead", "contacted", "discovery"].includes(p.status));

  return (
    <>
      <PageHeader
        title="Finance & Accounting"
        subtitle="Real revenue and itemized expenses (OpEx & Company Assets) ready for Profit & Loss, Financial Position, and Tax reporting."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="ghost" onClick={() => setResetOpen(true)}>Reset counters</Button>
            <Button variant="subtle" onClick={() => setExpForm(blankExpense())}>+ Record expense</Button>
            <Button onClick={() => setPayForm(blankPayment())}>+ Record payment</Button>
          </div>
        }
      />

      {summary.finance_reset_at ? (
        <div className="mb-4 px-4 py-2.5 rounded-xl border border-sand/30 bg-sand/10 text-xs text-sand flex flex-wrap items-center justify-between gap-2">
          <span>
            Running totals count money from <strong>{new Date(summary.finance_reset_at).toLocaleString()}</strong>. Bank balance and all historical ledgers below remain preserved.
          </span>
          <Link to="/admin/dashboard/settings" className="underline font-medium">Manage in Settings →</Link>
        </div>
      ) : null}

      <div className="grid grid-cols-2 xl:grid-cols-5 gap-3 md:gap-4">
        <Stat label="Gross revenue" value={money(t.revenue)} hint={`${money(t.revenue_this_month)} this month`} />
        <Stat label="Total expenses" value={money(t.expenses)} tone="sand" hint={`OpEx ${money(t.operating_expenses)} · Assets ${money(t.capital_expenses)}`} />
        <Stat label="Net profit / (loss)" value={money(t.net_profit)} tone={t.net_profit >= 0 ? "accent" : "sand"} hint={`Margin ${t.profit_margin}%`} />
        <Stat label="Bank balance" value={money(summary.bank_balance)} tone="accent" hint="Set manually in Settings" />
        <Stat label="Outstanding" value={money(t.outstanding)} tone="sand" hint="Signed, not yet paid" />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 mt-4">
        <Card title="Revenue vs. Expenses by month" className="xl:col-span-2">
          <RevenueChart months={summary.months} />
        </Card>
        <div className="space-y-4">
          <Card title="Expenses by category">
            {!summary.expenses_by_category?.length ? (
              <p className="text-sm text-dim">No expenses recorded in the active period.</p>
            ) : (
              <ul className="space-y-2.5">
                {summary.expenses_by_category.map((c) => {
                  const pct = t.expenses > 0 ? Math.round((c.total / t.expenses) * 100) : 0;
                  return (
                    <li key={c.key} className="text-xs">
                      <div className="flex justify-between mb-1">
                        <span className="text-text">{c.label}</span>
                        <span className="tabular-nums text-dim">{money(c.total)} ({pct}%)</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-raised overflow-hidden">
                        <div className="h-full rounded-full bg-sand" style={{ width: `${pct}%` }} />
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
          <Card title="Pass-through (not revenue)">
            <p className="font-display text-2xl font-semibold tabular-nums">{money(t.production_passthrough)}</p>
            <p className="text-xs text-dim mt-2">
              Client money paid for hosting, domains and external provider fees. Never counted as Methynix revenue or expense.
            </p>
          </Card>
        </div>
      </div>

      {/* Expenses Ledger */}
      <Card
        title="Company expenses (deducted from revenue)"
        className="mt-4"
        padded={false}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={expFilter}
              onChange={(e) => setExpFilter(e.target.value)}
              className="bg-ink border border-line rounded-lg px-2.5 py-1 text-xs text-text outline-none focus:border-accent"
            >
              <option value="all">All categories</option>
              <option value="operating">Operating (P&amp;L OpEx)</option>
              <option value="capital">Company Assets (CapEx)</option>
              {categories.map((c) => (
                <option key={c.key} value={c.key}>{c.label}</option>
              ))}
            </select>
            <Button variant="subtle" onClick={() => setExpForm(blankExpense())}>+ Add expense</Button>
          </div>
        }
      >
        {shownExpenses.length === 0 ? (
          <p className="p-5 text-sm text-dim">No expenses recorded yet. Add infrastructure, domain, hosting, asset, or maintenance costs to track true Net Profit.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[820px]">
              <thead>
                <tr className="text-left text-xs text-faint border-b border-line">
                  <th className="px-5 py-3 font-medium">Date</th>
                  <th className="px-5 py-3 font-medium">Description</th>
                  <th className="px-5 py-3 font-medium">Category</th>
                  <th className="px-5 py-3 font-medium">Type</th>
                  <th className="px-5 py-3 font-medium">Vendor / Method</th>
                  <th className="px-5 py-3 font-medium text-right">Amount</th>
                  <th className="px-5 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {shownExpenses.map((e) => (
                  <tr key={e.id}>
                    <td className="px-5 py-3 text-dim whitespace-nowrap">{fmtDate(e.date)}</td>
                    <td className="px-5 py-3">
                      <p className="font-medium">{e.title}</p>
                      {e.note ? <p className="text-xs text-faint">{e.note}</p> : null}
                    </td>
                    <td className="px-5 py-3 text-dim">{catLabel(e.category)}</td>
                    <td className="px-5 py-3">
                      <Pill tone={e.expense_type === "capital" ? "blue" : "neutral"}>
                        {e.expense_type === "capital" ? "CapEx (Asset)" : "OpEx (P&L)"}
                      </Pill>
                      {e.tax_deductible === false ? <span className="ml-1 text-[10px] text-faint">non-deductible</span> : null}
                    </td>
                    <td className="px-5 py-3 text-xs text-dim">
                      {e.vendor || "—"}{e.payment_method ? ` · ${e.payment_method}` : ""}
                    </td>
                    <td className="px-5 py-3 text-right tabular-nums text-sand font-medium">{money(e.amount)}</td>
                    <td className="px-5 py-3 text-right whitespace-nowrap space-x-3">
                      <button
                        onClick={() => setExpForm({ ...e, amount: String(e.amount), date: toInputDate(e.date) })}
                        className="text-xs text-accent"
                      >
                        Edit
                      </button>
                      <button onClick={() => removeExpense(e)} className="text-xs text-red-300">Delete</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card title="Client balances" className="mt-4" padded={false}>
        {billed.length === 0 ? (
          <p className="p-5 text-sm text-dim">No priced client projects yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[680px]">
              <thead>
                <tr className="text-left text-xs text-faint border-b border-line">
                  <th className="px-5 py-3 font-medium">Project</th>
                  <th className="px-5 py-3 font-medium text-right">Price</th>
                  <th className="px-5 py-3 font-medium text-right">Deposit</th>
                  <th className="px-5 py-3 font-medium text-right">Paid</th>
                  <th className="px-5 py-3 font-medium text-right">Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {billed.map((p) => {
                  const dep = Math.round(p.quote * ((p.deposit_percent || 40) / 100));
                  return (
                    <tr key={p.id}>
                      <td className="px-5 py-3"><Link to={`/admin/dashboard/clients/${p.id}`} className="hover:text-accent">{p.name}</Link></td>
                      <td className="px-5 py-3 text-right tabular-nums">{money(p.quote)}</td>
                      <td className={`px-5 py-3 text-right tabular-nums ${p.paid >= dep ? "text-dim" : "text-sand"}`}>{money(dep)} <span className="text-faint text-xs">({p.deposit_percent || 40}%)</span>{p.paid >= dep ? " ✓" : ""}</td>
                      <td className="px-5 py-3 text-right tabular-nums">{money(p.paid)}</td>
                      <td className="px-5 py-3 text-right tabular-nums">{money(Math.max(p.quote - p.paid, 0))}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card
        title="All payments (money in)"
        className="mt-4"
        padded={false}
        actions={
          <div className="inline-flex rounded-lg border border-line p-0.5 bg-ink">
            {[["all", "All"], ["development", "Revenue"], ["production", "Pass-through"]].map(([k, l]) => (
              <button key={k} onClick={() => setPayFilter(k)} className={`px-2.5 py-1 text-xs rounded-md ${payFilter === k ? "bg-raised text-text" : "text-dim"}`}>{l}</button>
            ))}
          </div>
        }
      >
        {shownPayments.length === 0 ? (
          <p className="p-5 text-sm text-dim">No payments.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[700px]">
              <thead>
                <tr className="text-left text-xs text-faint border-b border-line">
                  <th className="px-5 py-3 font-medium">Date</th>
                  <th className="px-5 py-3 font-medium">From / Project</th>
                  <th className="px-5 py-3 font-medium">Kind &amp; Method</th>
                  <th className="px-5 py-3 font-medium">Reference</th>
                  <th className="px-5 py-3 font-medium text-right">Amount</th>
                  <th className="px-5 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {shownPayments.map((p) => (
                  <tr key={p.id}>
                    <td className="px-5 py-3 text-dim whitespace-nowrap">{fmtDate(p.date)}</td>
                    <td className="px-5 py-3">
                      <p>{p.project_name || p.client_name || p.note || "—"}</p>
                      {p.client_name && p.project_name ? <p className="text-xs text-faint">{p.client_name}</p> : null}
                    </td>
                    <td className="px-5 py-3 text-xs text-faint">
                      {p.kind === "production" ? <Pill>pass-through</Pill> : p.stage ? <Pill tone={p.stage === "deposit" ? "sand" : "accent"}>{p.stage === "full" ? "full payment" : p.stage === "installment" ? "instalment" : p.stage}</Pill> : <Pill tone="accent">revenue</Pill>} {p.method}
                    </td>
                    <td className="px-5 py-3 text-xs text-dim">{p.reference || "—"}</td>
                    <td className="px-5 py-3 text-right tabular-nums font-medium">{money(p.amount)}</td>
                    <td className="px-5 py-3 text-right"><button onClick={() => removePayment(p)} className="text-xs text-red-300">Delete</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Record Payment Dialog */}
      <Dialog open={Boolean(payForm)} onClose={() => setPayForm(null)} title="Record payment" footer={<><Button variant="subtle" onClick={() => setPayForm(null)}>Cancel</Button><Button onClick={savePayment} disabled={busy === "payment"}>{busy === "payment" ? "Saving…" : "Record"}</Button></>}>
        {payForm ? (
          <div className="space-y-3">
            <Select
              label="Project"
              value={payForm.project_id}
              onChange={(e) => setPayForm({ ...payForm, project_id: e.target.value })}
              options={[{ value: "", label: "Not tied to a project" }, ...projects.map((p) => ({ value: p.id, label: `${p.name} — ${p.client.name}` }))]}
            />
            {!payForm.project_id ? <Field label="From (client name)" value={payForm.client_name} onChange={(e) => setPayForm({ ...payForm, client_name: e.target.value })} /> : null}
            <Select
              label="Kind"
              value={payForm.kind}
              onChange={(e) => setPayForm({ ...payForm, kind: e.target.value })}
              options={[{ value: "development", label: "Development (company revenue)" }, { value: "production", label: "Production costs (pass-through)" }]}
            />
            {payForm.kind === "development" && payForm.project_id ? (
              <Select
                label="Payment type"
                value={payForm.stage}
                onChange={(e) => setPayForm({ ...payForm, stage: e.target.value })}
                options={[
                  { value: "", label: "Automatic (first payment is the deposit)" },
                  { value: "deposit", label: "Deposit (upfront)" },
                  { value: "balance", label: "Remaining balance" },
                  { value: "full", label: "Full price, paid at once" },
                  { value: "installment", label: "Other instalment" },
                ]}
              />
            ) : null}
            <div className="grid grid-cols-2 gap-3">
              <Field label="Amount (TZS)" inputMode="numeric" value={payForm.amount} onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })} />
              <Field label="Date" type="date" value={payForm.date} onChange={(e) => setPayForm({ ...payForm, date: e.target.value })} />
              <Field label="Method" value={payForm.method} onChange={(e) => setPayForm({ ...payForm, method: e.target.value })} />
              <Field label="Reference" value={payForm.reference} onChange={(e) => setPayForm({ ...payForm, reference: e.target.value })} />
            </div>
            <Field label="Note" value={payForm.note} onChange={(e) => setPayForm({ ...payForm, note: e.target.value })} />
          </div>
        ) : null}
      </Dialog>

      {/* Record / Edit Expense Dialog */}
      <Dialog open={Boolean(expForm)} onClose={() => setExpForm(null)} title={expForm?.id ? "Edit expense" : "Record company expense"} footer={<><Button variant="subtle" onClick={() => setExpForm(null)}>Cancel</Button><Button onClick={saveExpense} disabled={busy === "expense"}>{busy === "expense" ? "Saving…" : expForm?.id ? "Save changes" : "Record expense"}</Button></>}>
        {expForm ? (
          <div className="space-y-3">
            <Field label="Description / Title" value={expForm.title} onChange={(e) => setExpForm({ ...expForm, title: e.target.value })} placeholder="e.g. Coolify VPS hosting, methynix.com renewal, ThinkPad laptop" />
            <div className="grid grid-cols-2 gap-3">
              <Select
                label="Category"
                value={expForm.category}
                onChange={(e) => {
                  const cat = categories.find((c) => c.key === e.target.value);
                  setExpForm({ ...expForm, category: e.target.value, expense_type: cat?.defaultType || expForm.expense_type });
                }}
                options={categories.map((c) => ({ value: c.key, label: c.label }))}
              />
              <Select
                label="Accounting class"
                value={expForm.expense_type}
                onChange={(e) => setExpForm({ ...expForm, expense_type: e.target.value })}
                options={[
                  { value: "operating", label: "Operating Expense (P&L)" },
                  { value: "capital", label: "Company Asset (CapEx)" },
                ]}
              />
              <Field label="Amount (TZS)" inputMode="numeric" value={expForm.amount} onChange={(e) => setExpForm({ ...expForm, amount: e.target.value })} />
              <Field label="Date" type="date" value={expForm.date} onChange={(e) => setExpForm({ ...expForm, date: e.target.value })} />
              <Field label="Vendor / Provider" value={expForm.vendor} onChange={(e) => setExpForm({ ...expForm, vendor: e.target.value })} placeholder="e.g. Cloudflare, DigitalOcean" />
              <Field label="Payment method" value={expForm.payment_method} onChange={(e) => setExpForm({ ...expForm, payment_method: e.target.value })} placeholder="Mastercard, M-Pesa, CRDB" />
            </div>
            <Field label="Receipt / Reference #" value={expForm.reference} onChange={(e) => setExpForm({ ...expForm, reference: e.target.value })} />
            <Field label="Notes" value={expForm.note} onChange={(e) => setExpForm({ ...expForm, note: e.target.value })} />
            <label className="flex items-center gap-2 text-xs text-dim cursor-pointer">
              <input
                type="checkbox"
                checked={expForm.tax_deductible !== false}
                onChange={(e) => setExpForm({ ...expForm, tax_deductible: e.target.checked })}
              />
              Tax-deductible business expense (for future TRA / Income Statement tax computation)
            </label>
          </div>
        ) : null}
      </Dialog>

      {/* Reset Counters Confirmation Dialog */}
      <Dialog
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        title="Reset dashboard money counters to zero?"
        footer={
          <>
            <Button variant="subtle" onClick={() => setResetOpen(false)} disabled={busy === "reset"}>Cancel</Button>
            <Button variant="danger" onClick={confirmReset} disabled={busy === "reset"}>
              {busy === "reset" ? "Resetting…" : "Yes, reset counters"}
            </Button>
          </>
        }
      >
        <div className="space-y-3 text-sm text-dim">
          <p>
            Are you sure? Total Revenue, Total Expenses, Net Profit, and Pass-Through counters will immediately reset to <strong className="text-text">TZS 0</strong> and start counting fresh from today.
          </p>
          <p className="text-xs">
            Your <strong className="text-text">Bank Balance</strong> will NOT be changed, and all <strong className="text-text">client records, payments, and expense entries</strong> stay safely preserved in the database for Reports.
          </p>
          <Field label="Optional note" value={resetNote} onChange={(e) => setResetNote(e.target.value)} placeholder="e.g. Starting fresh financial tracking" />
        </div>
      </Dialog>
    </>
  );
};
