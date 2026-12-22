import { useCallback, useEffect, useState } from "react";
import { auditApi } from "../../api/adminApi";
import { useUI } from "../../context/UIContext";
import { PageHeader, Card, Button, Pill } from "./ui";

const toneFor = (status) => (status === "fail" ? "red" : status === "warning" ? "sand" : "accent");

export const AuditLogs = () => {
  const { showToast } = useUI();
  const [tab, setTab] = useState("logs");
  const [logsData, setLogsData] = useState(null);
  const [lockouts, setLockouts] = useState([]);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [expanded, setExpanded] = useState(null);

  const loadLogs = useCallback(() => {
    auditApi
      .listLogs({ page, limit: 40, status: status || undefined, search: search.trim() || undefined })
      .then(setLogsData)
      .catch((e) => showToast(e.message, "error"));
  }, [page, status, search, showToast]);

  const loadLockouts = useCallback(() => {
    auditApi
      .listLockouts()
      .then((rows) => {
        setNowMs(Date.now());
        setLockouts(rows);
      })
      .catch((e) => showToast(e.message, "error"));
  }, [showToast]);

  useEffect(() => {
    if (tab === "logs") loadLogs();
    else loadLockouts();
  }, [tab, loadLogs, loadLockouts]);

  const unban = async (item) => {
    if (!window.confirm(`Unban and clear lockout history for IP ${item.ip}?`)) return;
    try {
      await auditApi.unbanIp(item.id);
      showToast(`IP ${item.ip} unbanned.`);
      loadLockouts();
    } catch (e) {
      showToast(e.message, "error");
    }
  };

  const bannedCount = lockouts.filter((l) => l.permanently_banned).length;

  return (
    <>
      <PageHeader
        title="System Audit Logs & Security"
        subtitle="Full audit trail of admin actions, login attempts, exponential lockouts (5 attempts -> 15m / 60m / 240m), and permanent IP bans."
        actions={
          <div className="inline-flex rounded-lg border border-line p-0.5 bg-surface">
            <button
              onClick={() => setTab("logs")}
              className={`px-3 py-1.5 text-xs rounded-md ${tab === "logs" ? "bg-raised text-text font-medium" : "text-dim"}`}
            >
              Audit Logs
            </button>
            <button
              onClick={() => setTab("lockouts")}
              className={`px-3 py-1.5 text-xs rounded-md ${tab === "lockouts" ? "bg-raised text-text font-medium" : "text-dim"}`}
            >
              IP Lockouts &amp; Bans {bannedCount ? `(${bannedCount})` : ""}
            </button>
          </div>
        }
      />

      {tab === "logs" ? (
        <Card
          title={`Activity log${logsData ? ` (${logsData.total} entries)` : ""}`}
          padded={false}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <input
                value={search}
                onChange={(e) => { setPage(1); setSearch(e.target.value); }}
                placeholder="Search action, IP, email…"
                className="bg-ink border border-line rounded-lg px-3 py-1.5 text-xs text-text outline-none focus:border-accent"
              />
              <select
                value={status}
                onChange={(e) => { setPage(1); setStatus(e.target.value); }}
                className="bg-ink border border-line rounded-lg px-2.5 py-1.5 text-xs text-text outline-none focus:border-accent"
              >
                <option value="">All statuses</option>
                <option value="success">Success</option>
                <option value="warning">Warning</option>
                <option value="fail">Fail</option>
              </select>
              <Button variant="ghost" onClick={loadLogs}>Refresh</Button>
            </div>
          }
        >
          {!logsData ? (
            <p className="p-5 text-sm text-dim">Loading audit logs…</p>
          ) : logsData.items.length === 0 ? (
            <p className="p-5 text-sm text-dim">No audit logs match your filter.</p>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-sm min-w-[820px]">
                  <thead>
                    <tr className="text-left text-xs text-faint border-b border-line">
                      <th className="px-5 py-3 font-medium">Timestamp</th>
                      <th className="px-5 py-3 font-medium">Action</th>
                      <th className="px-5 py-3 font-medium">Status</th>
                      <th className="px-5 py-3 font-medium">Actor / IP</th>
                      <th className="px-5 py-3 font-medium">Summary</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {logsData.items.map((row) => (
                      <tr
                        key={row.id}
                        onClick={() => setExpanded(expanded === row.id ? null : row.id)}
                        className="hover:bg-raised/30 cursor-pointer"
                      >
                        <td className="px-5 py-3 text-xs text-dim whitespace-nowrap">
                          {new Date(row.created_at).toLocaleString("en-GB")}
                        </td>
                        <td className="px-5 py-3 font-mono text-xs text-text whitespace-nowrap">{row.action}</td>
                        <td className="px-5 py-3"><Pill tone={toneFor(row.status)}>{row.status}</Pill></td>
                        <td className="px-5 py-3 text-xs">
                          <p className="text-text">{row.actor_email || row.actor_type}</p>
                          <p className="text-faint font-mono">{row.ip || "—"}</p>
                        </td>
                        <td className="px-5 py-3 text-xs text-dim">
                          <p>{row.summary}</p>
                          {expanded === row.id && row.meta && Object.keys(row.meta).length ? (
                            <pre className="mt-2 p-2.5 rounded-lg bg-ink border border-line text-[11px] text-faint overflow-x-auto">
                              {JSON.stringify({ method: row.method, path: row.path, ...row.meta }, null, 2)}
                            </pre>
                          ) : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {logsData.pages > 1 ? (
                <div className="flex items-center justify-between px-5 py-3 border-t border-line text-xs text-dim">
                  <span>Page {logsData.page} of {logsData.pages}</span>
                  <div className="flex gap-2">
                    <Button variant="ghost" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
                    <Button variant="ghost" disabled={page >= logsData.pages} onClick={() => setPage((p) => p + 1)}>Next</Button>
                  </div>
                </div>
              ) : null}
            </>
          )}
        </Card>
      ) : (
        <Card
          title="Tracked IPs, Active Lockouts & Permanent Bans"
          padded={false}
          actions={<Button variant="ghost" onClick={loadLockouts}>Refresh</Button>}
        >
          {lockouts.length === 0 ? (
            <p className="p-5 text-sm text-dim">No failed login lockouts or banned IPs recorded.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm min-w-[740px]">
                <thead>
                  <tr className="text-left text-xs text-faint border-b border-line">
                    <th className="px-5 py-3 font-medium">IP Address</th>
                    <th className="px-5 py-3 font-medium">State</th>
                    <th className="px-5 py-3 font-medium">Fails / Lockouts</th>
                    <th className="px-5 py-3 font-medium">Last Tried Email</th>
                    <th className="px-5 py-3 font-medium">Locked Until / Banned At</th>
                    <th className="px-5 py-3" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {lockouts.map((l) => {
                    const activeLock = l.locked_until && new Date(l.locked_until).getTime() > nowMs;
                    return (
                      <tr key={l.id}>
                        <td className="px-5 py-3 font-mono text-xs">{l.ip}</td>
                        <td className="px-5 py-3">
                          {l.permanently_banned ? (
                            <Pill tone="red">PERMANENTLY BANNED</Pill>
                          ) : activeLock ? (
                            <Pill tone="sand">LOCKED OUT</Pill>
                          ) : (
                            <Pill>MONITORING</Pill>
                          )}
                        </td>
                        <td className="px-5 py-3 text-xs text-dim">
                          {l.failed_attempts} / 5 fails · {l.lockout_count} / 3 lockouts
                        </td>
                        <td className="px-5 py-3 text-xs text-dim">{l.last_email || "—"}</td>
                        <td className="px-5 py-3 text-xs text-dim">
                          {l.permanently_banned
                            ? `Banned ${new Date(l.banned_at).toLocaleString("en-GB")}`
                            : activeLock
                            ? `Until ${new Date(l.locked_until).toLocaleString("en-GB")}`
                            : "—"}
                        </td>
                        <td className="px-5 py-3 text-right">
                          <button onClick={() => unban(l)} className="text-xs text-accent hover:underline">
                            Unban / Clear
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}
    </>
  );
};
