import { useEffect, useMemo, useState } from "react";
import apiClient from "../../api/apiClient";
import { useUI } from "../../context/UIContext";
import { Input } from "../../components/ui/Input";
import { ConfirmModal } from "../../components/ui/ConfirmModal";
import { PageHeader, fmtDate } from "./ui";

const FILTERS = [
  { key: "all", label: "Everyone" },
  { key: "contact", label: "Used the contact form" },
  { key: "updates", label: "Wants updates" },
];
const AUDIENCES = [
  { key: "all", label: "Everyone" },
  { key: "contact", label: "Contact form only" },
  { key: "updates", label: "Updates only" },
];

const Badge = ({ category }) => (
  <span className={`font-mono text-[10px] uppercase tracking-label rounded-full px-2 py-0.5 border ${category === "contact" ? "text-sand border-sand/40" : "text-accent border-accent/40"}`}>
    {category === "contact" ? "Contact form" : "Updates"}
  </span>
);

export const People = () => {
  const { showToast } = useUI();
  const [people, setPeople] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("all");
  const [q, setQ] = useState("");
  const [toDelete, setToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [mail, setMail] = useState({ audience: "all", subject: "", message: "" });
  const [confirmSend, setConfirmSend] = useState(false);
  const [sending, setSending] = useState(false);

  const load = () =>
    apiClient.get("/admin/people").then((r) => setPeople(r.data.data || [])).finally(() => setLoading(false));
  useEffect(() => { load().catch((e) => showToast(e.message, "error")); }, []);

  const counts = useMemo(() => ({
    all: people.length,
    contact: people.filter((p) => p.category === "contact").length,
    updates: people.filter((p) => p.category === "updates").length,
  }), [people]);

  const shown = people.filter(
    (p) => (filter === "all" || p.category === filter) && `${p.name} ${p.email}`.toLowerCase().includes(q.toLowerCase())
  );

  const reachable = (aud) => people.filter((p) => !p.unsubscribed && (aud === "all" || p.category === aud)).length;

  const remove = async () => {
    setDeleting(true);
    try {
      await apiClient.delete(`/admin/people/${toDelete.id}`);
      await load();
      showToast("Removed.");
      setToDelete(null);
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setDeleting(false);
    }
  };

  const askSend = (e) => {
    e.preventDefault();
    if (!mail.subject.trim() || !mail.message.trim()) return showToast("Add a subject and a message.", "error");
    if (reachable(mail.audience) === 0) return showToast("Nobody to send to in that group.", "error");
    setConfirmSend(true);
  };

  const send = async () => {
    setSending(true);
    try {
      const r = await apiClient.post("/admin/people/send", mail);
      const { sent, failed } = r.data.data;
      showToast(failed ? `Sent to ${sent}; ${failed} failed.` : `Email sent to ${sent} ${sent === 1 ? "person" : "people"}.`, failed ? "error" : "ok");
      if (!failed) setMail({ ...mail, subject: "", message: "" });
      setConfirmSend(false);
    } catch (err) {
      showToast(err.response?.data?.message || err.message, "error");
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      <PageHeader title="Interested people" subtitle="Everyone who wrote to us or asked for updates." />

      <div className="grid grid-cols-1 xl:grid-cols-5 gap-8">
        <div className="xl:col-span-3">
          <div className="flex flex-wrap items-center gap-3 mb-4">
            <div className="flex flex-wrap gap-1 rounded-xl border border-line bg-surface p-1">
              {FILTERS.map((f) => (
                <button key={f.key} onClick={() => setFilter(f.key)} className={`px-3 py-1.5 rounded-lg text-sm ${filter === f.key ? "bg-raised text-text" : "text-dim hover:text-text"}`}>
                  {f.label} <span className="text-faint ml-1">{counts[f.key]}</span>
                </button>
              ))}
            </div>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name or email" className="bg-ink border border-line rounded-lg px-3 py-2 text-sm outline-none focus:border-accent flex-1 min-w-[160px]" />
          </div>

          {loading ? (
            <p className="text-dim text-sm">Loading…</p>
          ) : shown.length === 0 ? (
            <p className="text-dim text-sm">Nobody here yet.</p>
          ) : (
            <div className="space-y-3">
              {shown.map((p) => (
                <div key={p.id} className="rounded-xl border border-line bg-surface p-4">
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-medium">{p.name}</p>
                        <Badge category={p.category} />
                        {p.unsubscribed ? <span className="font-mono text-[10px] uppercase tracking-label text-faint">Unsubscribed</span> : null}
                      </div>
                      <a href={`mailto:${p.email}`} className="text-sm text-accent hover:underline break-all">{p.email}</a>
                      {p.phone ? <span className="text-sm text-dim ml-3">{p.phone}</span> : null}
                      <p className="text-xs text-faint mt-1">
                        {p.category === "contact" ? "Wrote to us" : `From ${p.source || "the site"}`} · {fmtDate(p.last_contact_at || p.created_at)}
                        {p.need ? ` · ${p.need}` : ""}
                      </p>
                      {p.last_message ? <p className="text-sm text-dim mt-2 line-clamp-3 whitespace-pre-wrap">{p.last_message}</p> : null}
                    </div>
                    <button onClick={() => setToDelete(p)} className="text-sm text-red-300 hover:text-red-200 shrink-0">Delete</button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <form onSubmit={askSend} className="xl:col-span-2 rounded-2xl border border-line bg-surface p-6 space-y-4 h-fit">
          <h2 className="font-display text-xl font-semibold">Send an email</h2>
          <label className="flex flex-col gap-2">
            <span className="text-xs font-medium text-dim">Send to</span>
            <select value={mail.audience} onChange={(e) => setMail({ ...mail, audience: e.target.value })} className="bg-ink border border-line p-3.5 rounded-lg text-text outline-none focus:border-accent">
              {AUDIENCES.map((a) => (
                <option key={a.key} value={a.key}>{a.label} ({reachable(a.key)})</option>
              ))}
            </select>
          </label>
          <Input label="Subject" value={mail.subject} onChange={(e) => setMail({ ...mail, subject: e.target.value })} placeholder="What is new at Methynix" />
          <Input label="Message" type="textarea" value={mail.message} onChange={(e) => setMail({ ...mail, message: e.target.value })} placeholder="Write the email. Each person is greeted by name and gets an unsubscribe link." />
          <button type="submit" className="w-full py-3 rounded-lg bg-accent text-accentInk font-medium hover:bg-accentDeep hover:text-text transition-colors">
            Review and send
          </button>
          <p className="text-xs text-faint">People who unsubscribed are skipped automatically.</p>
        </form>
      </div>

      <ConfirmModal open={Boolean(toDelete)} busy={deleting} message={`Remove ${toDelete?.name} (${toDelete?.email}) from the list?`} onConfirm={remove} onCancel={() => setToDelete(null)} />
      <ConfirmModal open={confirmSend} busy={sending} title="Send this email?" confirmLabel="Send now" message={`This goes to ${reachable(mail.audience)} ${reachable(mail.audience) === 1 ? "person" : "people"} (${AUDIENCES.find((a) => a.key === mail.audience).label.toLowerCase()}). It cannot be undone.`} onConfirm={send} onCancel={() => setConfirmSend(false)} />
    </>
  );
};
