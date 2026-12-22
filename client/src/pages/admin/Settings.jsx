import { useEffect, useState } from "react";
import { settingsApi } from "../../api/adminApi";
import { useUI } from "../../context/UIContext";
import { PageHeader, Card, Button, Dialog, Field, money, fmtDate } from "./ui";

const num = (v) => Number(String(v ?? "").replace(/[,\s]/g, "")) || 0;

export const Settings = () => {
  const { showToast } = useUI();
  const [saved, setSaved] = useState(null);
  const [deposit, setDeposit] = useState("");
  const [bank, setBank] = useState("");
  const [busy, setBusy] = useState("");
  const [resetOpen, setResetOpen] = useState(false);
  const [resetNote, setResetNote] = useState("");

  const apply = (s) => {
    setSaved(s);
    setDeposit(String(s.deposit_percent));
    setBank(String(s.bank_balance || 0));
  };

  useEffect(() => {
    settingsApi.getFinance().then(apply).catch((e) => showToast(e.message, "error"));
  }, [showToast]);

  if (!saved) return <p className="text-sm text-dim">Loading…</p>;

  const run = (name, fn, message) => async () => {
    setBusy(name);
    try {
      apply(await fn());
      showToast(message);
    } catch (e) {
      showToast(e.message, "error");
    } finally {
      setBusy("");
    }
  };

  const confirmReset = async () => {
    setBusy("reset");
    try {
      apply(await settingsApi.resetFinance(resetNote));
      setResetOpen(false);
      setResetNote("");
      showToast("Financial counters reset to zero starting today. Bank balance and client records were preserved.");
    } catch (e) {
      showToast(e.message, "error");
    } finally {
      setBusy("");
    }
  };

  return (
    <>
      <PageHeader title="Settings" subtitle="Deposit policy, bank balance set aside, and financial counter resets." />

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <div className="space-y-4">
          <Card title="Upfront deposit">
            <p className="text-sm text-dim mb-4">
              Share of the price a client pays before work starts. Each project keeps the percentage it was created with, so changing this affects <strong className="text-text">new projects only</strong>.
            </p>
            <div className="max-w-[200px]">
              <Field label="Deposit %" inputMode="decimal" value={deposit} onChange={(e) => setDeposit(e.target.value)} />
            </div>
            <div className="mt-4">
              <Button disabled={busy === "deposit"} onClick={run("deposit", () => settingsApi.setFinance({ deposit_percent: num(deposit) }), "Deposit saved for new projects.")}>
                {busy === "deposit" ? "Saving…" : "Save deposit"}
              </Button>
            </div>
          </Card>

          <Card title="Bank balance set aside">
            <p className="text-sm text-dim mb-4">
              The net amount sitting in the bank that is set aside for future plans (CRDB). Entered manually and <strong className="text-text">never touched</strong> when resetting financial counters.
              {saved.bank_balance_updated_at ? ` Last updated ${fmtDate(saved.bank_balance_updated_at)}.` : ""}
            </p>
            <div className="max-w-xs">
              <Field label="Amount (TZS)" inputMode="numeric" value={bank} onChange={(e) => setBank(e.target.value)} hint={num(bank) ? money(num(bank)) : ""} />
            </div>
            <div className="mt-4">
              <Button disabled={busy === "bank"} onClick={run("bank", () => settingsApi.setFinance({ bank_balance: num(bank) }), "Bank balance updated.")}>
                {busy === "bank" ? "Saving…" : "Update balance"}
              </Button>
            </div>
          </Card>
        </div>

        <Card title="Start afresh — Reset dashboard money counters">
          <p className="text-sm text-dim mb-3">
            Reset displayed <strong className="text-text">Total Revenue, Total Expenses, Net Profit, and Pass-Through</strong> numbers to <strong className="text-text">TZS 0</strong> so money in and out starts counting fresh from today.
          </p>
          <ul className="text-xs text-dim space-y-1.5 mb-4 list-disc pl-4">
            <li><strong className="text-text">Bank balance is NOT reset</strong> (you manage it manually).</li>
            <li><strong className="text-text">Client details, balances, payments, and expenses are NEVER deleted</strong> — full accounting history remains intact for Reports and tax preparation.</li>
          </ul>

          {saved.finance_reset_at ? (
            <div className="p-3 rounded-lg border border-sand/30 bg-sand/10 text-xs text-sand mb-4">
              Active reset baseline: counting dashboard money from <strong>{new Date(saved.finance_reset_at).toLocaleString()}</strong>.
            </div>
          ) : (
            <p className="text-xs text-faint mb-4">Currently showing all-time running totals (no active reset baseline).</p>
          )}

          <div className="flex flex-wrap gap-2">
            <Button variant="danger" onClick={() => setResetOpen(true)}>
              Reset financial counters to zero
            </Button>
            {saved.finance_reset_at ? (
              <Button
                variant="ghost"
                disabled={busy === "clear"}
                onClick={run("clear", () => settingsApi.clearFinanceReset(), "Restored all-time dashboard financial totals.")}
              >
                {busy === "clear" ? "Restoring…" : "Restore all-time view"}
              </Button>
            ) : null}
          </div>

          {saved.finance_reset_history?.length ? (
            <div className="mt-5 pt-4 border-t border-line">
              <p className="text-xs font-medium text-dim mb-2">Previous resets</p>
              <ul className="space-y-1.5 text-xs text-faint max-h-40 overflow-y-auto">
                {[...saved.finance_reset_history].reverse().map((h, i) => (
                  <li key={i} className="flex justify-between gap-2">
                    <span className="truncate">{h.note || "Manual reset"}</span>
                    <span className="shrink-0">{new Date(h.at).toLocaleDateString("en-GB")}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </Card>
      </div>

      <Dialog
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        title="Are you sure you want to reset money counters?"
        footer={
          <>
            <Button variant="subtle" onClick={() => setResetOpen(false)} disabled={busy === "reset"}>Cancel</Button>
            <Button variant="danger" onClick={confirmReset} disabled={busy === "reset"}>
              {busy === "reset" ? "Resetting…" : "Yes, reset counters to zero"}
            </Button>
          </>
        }
      >
        <div className="space-y-3 text-sm text-dim">
          <p>
            This will immediately set your dashboard&apos;s <strong className="text-text">Total Revenue, Total Expenses, Net Profit, and Pass-Through</strong> counters to <strong className="text-text">TZS 0</strong> and start counting fresh from right now.
          </p>
          <p className="text-xs">
            Your <strong className="text-text">Bank Balance</strong> will remain unchanged, and all <strong className="text-text">client records, payments, and expense entries</strong> will remain safely stored in the database for Reports.
          </p>
          <Field
            label="Reason / note (optional)"
            value={resetNote}
            onChange={(e) => setResetNote(e.target.value)}
            placeholder="e.g. Starting fresh for Q1 / new fiscal period"
          />
        </div>
      </Dialog>
    </>
  );
};
