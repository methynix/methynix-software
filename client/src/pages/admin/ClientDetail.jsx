import { useCallback, useEffect, useRef, useState, lazy, Suspense } from "react";
import { useNavigate, useParams, Link } from "react-router-dom";
import { clientsApi, paymentsApi, fileToBase64 } from "../../api/adminApi";
import { useUI } from "../../context/UIContext";
import { SkeletonClientDetail, SkeletonEditor } from "../../components/ui/Skeleton";
import { PageHeader, Card, Button, Dialog, Field, Select, Pill, Empty, money, fmtDate, toInputDate, dueLabel, dueTone } from "./ui";
import { STAGES, stage, FILE_CATEGORIES, trackedDeadline } from "./constants";
import { LeadForm, leadPayload } from "./LeadForm";
import { BRAND_LIST, getBrand } from "../../features/documents/brands";
import { defaultWorking } from "../../features/documents/defaults";
import { amountInWords } from "../../features/documents/format";

// The editor pulls in the PDF renderer; load it only when a document is opened.
const DocumentEditor = lazy(() => import("../../features/documents/DocumentEditor").then((m) => ({ default: m.DocumentEditor })));
const loadRender = () => import("../../features/documents/pdf/render");

const FLOW = STAGES.filter((s) => !["on_hold", "lost", "maintenance"].includes(s.key));
const MAX_UPLOAD = 25 * 1024 * 1024;

// Proposal -> contract -> technical document. A document can be generated here,
// uploaded from the computer, or linked from R2; any of them counts as "added".
const DOCS = [
  { type: "proposal", label: "Proposal", field: "proposal_doc_id", category: "proposal", needs: null },
  { type: "contract", label: "Contract (agreement)", field: "contract_doc_id", category: "contract", needs: "proposal" },
  { type: "technical", label: "Technical document", field: "technical_doc_id", category: "technical_doc", needs: "contract" },
];
const NEEDS_TEXT = { proposal: "Needs the proposal first", contract: "Needs the contract first" };
const STAGE_OPTIONS = (pct) => [
  { value: "deposit", label: `${pct}% deposit (upfront)` },
  { value: "balance", label: "Remaining balance" },
  { value: "full", label: "Full price, paid at once" },
  { value: "installment", label: "Other instalment" },
];

const Stepper = ({ status }) => {
  const idx = status === "maintenance" ? FLOW.length - 1 : FLOW.findIndex((s) => s.key === status);
  return (
    <div className="flex gap-1 overflow-x-auto pb-1">
      {FLOW.map((s, i) => (
        <div key={s.key} className="flex-1 min-w-[64px]">
          <div className={`h-1.5 rounded-full ${i <= idx ? "bg-accent" : "bg-raised"}`} />
          <p className={`text-[10px] mt-1.5 truncate ${i === idx ? "text-text font-medium" : "text-faint"}`}>{s.label}</p>
        </div>
      ))}
    </div>
  );
};

const emptyPayment = (stage = "deposit", amount = "") => ({ stage, amount, price: "", kind: "development", date: toInputDate(new Date()), method: "Mobile money", reference: "", note: "" });

export const ClientDetail = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { showToast } = useUI();
  const [project, setProject] = useState(null);
  const [editing, setEditing] = useState(null); // lead form
  const [doc, setDoc] = useState(null); // { working, docId }
  const [payment, setPayment] = useState(null);
  const [upload, setUpload] = useState(null);
  const [maint, setMaint] = useState(null); // { date }
  const [link, setLink] = useState(null); // { items, picked: { key: { category } }, prefix, preset }
  const [mail, setMail] = useState(null); // { to, subject, message, ids }
  const [busy, setBusy] = useState("");
  const editorRef = useRef(null);
  const [scrollTick, setScrollTick] = useState(0);

  const load = useCallback(() => clientsApi.get(id).then(setProject).catch((e) => showToast(e.message, "error")), [id, showToast]);
  useEffect(() => { load(); }, [load]);
  // Bring the editor into view whenever a document is opened.
  useEffect(() => {
    if (scrollTick) editorRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [scrollTick]);

  if (!project) return <SkeletonClientDetail />;

  const s = stage(project.status);
  const R = project.readiness;
  const pctDep = project.deposit_percent || 40;
  const deposit = R.deposit_due;
  const balance = R.balance;
  // Amount that fits each payment type, so recording one is a single click.
  const suggest = (stage) => String(stage === "deposit" ? R.deposit_remaining || deposit || "" : stage === "installment" ? "" : balance || project.quote || "");
  const devPayments = project.payments.filter((p) => p.kind === "development");
  const docById = (docId) => project.documents.find((d) => d.id === docId);
  const proposal = docById(project.proposal_doc_id);

  const setStatus = async (status) => {
    let sendEmail = true;
    if (status === "completed" && project.status !== "completed") {
      if (project.client.email) {
        sendEmail = window.confirm(`Mark completed and email ${project.client.email}?\n\nOK = mark completed and send the completion email.\nCancel = choose to mark completed without emailing.`);
        if (!sendEmail && !window.confirm("Mark completed WITHOUT sending any email?")) return;
      } else if (!window.confirm("Mark completed? There is no client email, so no email will go out.")) return;
    }
    try {
      const r = await clientsApi.update(project.id, { status, send_email: sendEmail });
      await load();
      if (r.emailed) showToast("Completed. The client has been emailed.");
      else if (r.emailError) showToast(r.emailError, "error");
      else showToast(`Moved to ${stage(status).label}.`);
    } catch (e) {
      showToast(e.message, "error");
    }
  };

  const openEditor = (working, docId = null) => {
    setDoc({ working, docId });
    setScrollTick((t) => t + 1);
  };

  const generate = (type, brand) => {
    const need = DOCS.find((d) => d.type === type)?.needs;
    if (need && !R.has[need]) {
      showToast(`${NEEDS_TEXT[need]}.`, "error");
      return;
    }
    openEditor(defaultWorking(type, { brand, project, proposal }));
  };

  const onDocSaved = async (saved) => {
    setDoc((d) => ({ ...d, docId: saved.id }));
    const meta = DOCS.find((x) => x.type === saved.type);
    const patch = {};
    if (meta && project[meta.field] !== saved.id) patch[meta.field] = saved.id;
    if (saved.data?.brand && saved.data.brand !== project.brand) patch.brand = saved.data.brand;
    // The proposal sets the price until a contract exists; the contract is final.
    if ((saved.type === "contract" || (saved.type === "proposal" && !project.contract_doc_id)) && saved.total) patch.quote = saved.total;
    if (Object.keys(patch).length) await clientsApi.update(project.id, patch);

    // If this document was a receipt for a payment, link it to the payment
    const paymentId = doc?.working?.paymentId || doc?.paymentId || doc?.working?.data?.paymentId || saved.data?.paymentId;
    if (saved.type === "receipt" && paymentId) {
      await paymentsApi.update(paymentId, { receipt_doc_id: saved.id });
    }

    await load();
  };

  const saveLead = async () => {
    try {
      await clientsApi.update(project.id, leadPayload(editing));
      setEditing(null);
      await load();
      showToast("Project updated.");
    } catch (e) {
      showToast(e.message, "error");
    }
  };

  const remove = async () => {
    if (!window.confirm(`Delete ${project.name}? Its payments stay in Finance and its files stay in R2.`)) return;
    await clientsApi.remove(project.id);
    navigate("/admin/dashboard/clients");
  };

  const openPayment = (stage = "deposit") => setPayment({ ...emptyPayment(stage, suggest(stage)), note: stage === "deposit" ? `${pctDep}% upfront deposit` : stage === "balance" ? "Remaining balance" : "" });

  const recordPayment = async () => {
    setBusy("payment");
    try {
      const amount = Number(String(payment.amount).replace(/[,\s]/g, ""));
      // Everything else (deposit, balance, completion) is worked out from the price.
      const price = Number(String(payment.price || "").replace(/[,\s]/g, ""));
      if (!project.quote && price > 0) await clientsApi.update(project.id, { quote: price });
      const saved = await paymentsApi.create({ ...payment, project_id: project.id, amount });
      setPayment(null);
      await load();
      showToast(saved.note || (saved.kind === "development" ? "Development payment recorded." : "Pass-through payment recorded."));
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
  };

  const makeReceipt = (p) => {
    if (p.receipt_doc_id && docById(p.receipt_doc_id)) return openEditor(docById(p.receipt_doc_id), p.receipt_doc_id);
    const w = defaultWorking("receipt", { brand: project.brand, project });
    const paidBefore = devPayments.filter((x) => new Date(x.date) <= new Date(p.date) && x.id !== p.id).reduce((sum, x) => sum + x.amount, 0);
    w.data = {
      ...w.data,
      date: toInputDate(p.date),
      paymentFor: `${project.name} — ${p.stage === "deposit" || p.is_deposit ? `${pctDep}% upfront deposit` : p.stage === "full" ? "full payment" : p.stage === "balance" ? "remaining balance" : p.kind === "production" ? "production costs" : "development payment"}`,
      totalAmount: String(project.quote || p.amount),
      amountPaid: String(p.amount),
      balanceDue: String(Math.max((project.quote || p.amount) - paidBefore - p.amount, 0)),
      amountInWords: amountInWords(p.amount),
      method: /bank/i.test(p.method) ? "bank" : /cash/i.test(p.method) ? "cash" : "mobile",
    };
    w.total = project.quote || p.amount;
    w.paymentId = p.id;
    w.data.paymentId = p.id;
    openEditor(w);
  };

  const openFile = async (f) => {
    try {
      const url = await clientsApi.fileUrl(project.id, f.id);
      window.open(url, "_blank", "noopener");
    } catch (e) {
      showToast(e.message, "error");
    }
  };

  const removeFile = async (f) => {
    if (!window.confirm(`Delete ${f.name} from R2?`)) return;
    try {
      await clientsApi.removeFile(project.id, f.id);
      load();
    } catch (e) {
      showToast(e.message, "error");
    }
  };

  const doUpload = async () => {
    if (!upload.category) return showToast("Choose what kind of document this is.", "error");
    if (!upload.file) return showToast("Choose a file.", "error");
    if (upload.file.size > MAX_UPLOAD) return showToast("Files must be under 25 MB.", "error");
    setBusy("upload");
    try {
      await clientsApi.uploadFile(project.id, {
        filename: upload.file.name,
        content_type: upload.file.type,
        category: upload.category,
        data: await fileToBase64(upload.file),
      });
      setUpload(null);
      await load();
      showToast(upload.category === "signed_contract" ? "Signed contract stored. Project moved to Signed." : "File uploaded to R2.");
    } catch (e) {
      showToast(e.message, "error");
    } finally {
      setBusy("");
    }
  };

  const saveMaint = async () => {
    if (!maint.date) return showToast("Pick the maintenance deadline.", "error");
    try {
      await clientsApi.update(project.id, { status: "maintenance", maintenance_deadline: maint.date, send_email: false });
      setMaint(null);
      await load();
      showToast("Maintenance deadline saved.");
    } catch (e) {
      showToast(e.message, "error");
    }
  };

  const openLink = async (prefix, preset = "") => {
    setLink({ items: null, picked: {}, prefix: prefix ?? `${project.storage_folder}/`, preset });
    try {
      const items = await clientsApi.r2Files(project.id, prefix);
      setLink((l) => ({ ...l, items }));
    } catch (e) {
      setLink(null);
      showToast(e.message, "error");
    }
  };

  const doLink = async () => {
    const files = Object.entries(link.picked).filter(([, v]) => v).map(([key, v]) => ({ key, category: v.category }));
    if (!files.length) return showToast("Tick at least one file.", "error");
    if (files.some((f) => !f.category)) return showToast("Choose what kind of document each file is.", "error");
    setBusy("link");
    try {
      await clientsApi.linkFiles(project.id, files);
      setLink(null);
      await load();
      showToast(`${files.length} file${files.length === 1 ? "" : "s"} linked. Nothing was re-uploaded.`);
    } catch (e) {
      showToast(e.message, "error");
    } finally {
      setBusy("");
    }
  };

  const openMail = () =>
    setMail({ to: project.client.email || "", subject: `${project.name} — ${getBrand(project.brand).legalName}`, message: `Hi ${project.client.name || "there"},\n\n`, ids: {} });

  const doMail = async () => {
    setBusy("mail");
    try {
      const r = await clientsApi.emailClient(project.id, {
        to: mail.to,
        subject: mail.subject,
        message: mail.message,
        file_ids: Object.keys(mail.ids).filter((k) => mail.ids[k]),
      });
      setMail(null);
      showToast(`Email sent${r.sent ? ` with ${r.sent} attachment${r.sent === 1 ? "" : "s"}` : ""}.`);
    } catch (e) {
      showToast(e.message, "error");
    } finally {
      setBusy("");
    }
  };

  const generateButtons = (type) => (
    <div className="flex flex-wrap gap-1.5">
      {BRAND_LIST.map((b) => (
        <Button key={b.key} variant="ghost" className="!px-2.5 !py-1.5 text-xs" onClick={() => generate(type, b.key)}>
          Generate as {b.label}
        </Button>
      ))}
    </div>
  );

  // Contextual next-step actions for the current stage.
  const nextActions = {
    lead: <Button onClick={() => setStatus("contacted")}>Mark contacted</Button>,
    contacted: (
      <>
        <Button variant="ghost" onClick={() => setStatus("discovery")}>Move to discovery</Button>
        {!R.has.proposal ? generateButtons("proposal") : null}
      </>
    ),
    discovery: proposal ? (
      <Button onClick={() => openEditor(proposal, proposal.id)}>Open proposal to send</Button>
    ) : R.has.proposal ? (
      <Button onClick={() => setStatus("proposal_sent")}>Mark proposal sent</Button>
    ) : (
      generateButtons("proposal")
    ),
    proposal_sent: (
      <>
        <Button onClick={() => setStatus("accepted")}>Client accepted</Button>
        <Button variant="danger" onClick={() => setStatus("lost")}>Lost</Button>
      </>
    ),
    accepted: project.contract_doc_id ? (
      <Button onClick={() => openEditor(docById(project.contract_doc_id), project.contract_doc_id)}>Open contract to send</Button>
    ) : R.has.contract ? (
      <Button onClick={() => setStatus("contract_sent")}>Mark contract sent</Button>
    ) : (
      generateButtons("contract")
    ),
    contract_sent: <Button onClick={() => setUpload({ file: null, category: "signed_contract" })}>Upload signed contract</Button>,
    signed: <Button onClick={() => openPayment("deposit")}>Record {pctDep}% deposit{R.deposit_remaining ? ` (${money(R.deposit_remaining)})` : ""}</Button>,
    deposit_paid: (
      <>
        {!R.has.technical && R.has.contract ? generateButtons("technical") : null}
        <Button onClick={() => setStatus("in_progress")}>Start the work</Button>
      </>
    ),
    in_progress: <Button onClick={() => setStatus("delivered")}>Mark delivered</Button>,
    delivered: (
      <>
        {balance ? <Button variant="ghost" onClick={() => openPayment("balance")}>Record balance ({money(balance)})</Button> : null}
        <Button onClick={() => setStatus("completed")}>Mark completed & email client</Button>
      </>
    ),
    completed: <Button variant="ghost" onClick={() => setMaint({ date: "" })}>Start maintenance</Button>,
    maintenance: (
      <>
        <Button onClick={() => setMaint({ date: toInputDate(project.maintenance_deadline) })}>{project.maintenance_deadline ? "Renew / change deadline" : "Set maintenance deadline"}</Button>
        <Button variant="ghost" onClick={() => setStatus("completed")}>End maintenance</Button>
      </>
    ),
    on_hold: <Button onClick={() => setStatus(project.status_history.filter((h) => h.status !== "on_hold").slice(-1)[0]?.status || "lead")}>Resume</Button>,
  }[project.status];

  const docFiles = project.files.filter((f) => f.name !== ".keep");

  return (
    <>
      <Link to="/admin/dashboard/clients" className="text-sm text-dim hover:text-text">← Clients</Link>
      <div className="mt-3" />
      <PageHeader
        title={project.name}
        subtitle={`${project.client.company || project.client.name || "No client"}${project.client.email ? ` · ${project.client.email}` : ""} · Ref ${String(project.ref_no || "").padStart(4, "0")} · ${getBrand(project.brand).legalName}`}
        actions={
          <>
            <Pill tone={s.tone}>{project.legacy ? "Past client" : s.label}</Pill>
            <Button variant="ghost" onClick={openMail}>Email client</Button>
            <select
              value={project.status}
              onChange={(e) => setStatus(e.target.value)}
              className="bg-surface border border-line rounded-lg px-2.5 py-2 text-sm outline-none focus:border-accent"
              aria-label="Stage"
            >
              {STAGES.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}
            </select>
            <Button variant="ghost" onClick={() => setEditing({ ...project, quote: String(project.quote || ""), start_date: toInputDate(project.start_date), deadline: toInputDate(project.deadline), maintenance_deadline: toInputDate(project.maintenance_deadline) })}>Edit</Button>
          </>
        }
      />

      {project.legacy ? (
        <Card className="mb-4">
          <p className="text-sm font-medium">Past client</p>
          <p className="text-xs text-dim mt-1">
            Finished before this system{project.completed_at ? ` (${fmtDate(project.completed_at)})` : ""}. Paid and settled: it is kept as a record only and does not appear in revenue, outstanding money or the pipeline.
          </p>
        </Card>
      ) : null}

      {project.legacy ? null : <Card className="mb-4">
        <Stepper status={project.status} />
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs text-faint">Next step</p>
            <p className="text-sm mt-0.5">{s.next}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">{nextActions}</div>
        </div>
        {trackedDeadline(project) ? (
          <p className={`text-xs mt-4 ${dueTone(trackedDeadline(project).date)}`}>{trackedDeadline(project).label} {fmtDate(trackedDeadline(project).date)} · {dueLabel(trackedDeadline(project).date)}</p>
        ) : null}
      </Card>}

      <div ref={editorRef}>
        {doc ? (
          <div className="rounded-2xl border border-accent/30 bg-surface p-5 md:p-7 mb-4">
            <Suspense fallback={<SkeletonEditor />}>
              <DocumentEditor
                doc={doc.working}
                docId={doc.docId}
                onChange={(w) => setDoc((d) => ({ ...d, working: w }))}
                project={project}
                onProjectChange={() => load()}
                showToast={showToast}
                onSaved={async (saved) => {
                  if (doc.working.paymentId && !doc.docId) await paymentsApi.update(doc.working.paymentId, { receipt_doc_id: saved.id });
                  await onDocSaved(saved);
                }}
                onCancel={() => setDoc(null)}
              />
            </Suspense>
          </div>
        ) : null}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <div className="xl:col-span-2 space-y-4">
          <Card title="Documents" padded={false}>
            <ul className="divide-y divide-line">
              {DOCS.map((meta) => {
                const d = docById(project[meta.field]);
                const versions = project.files.filter((f) => f.category === meta.category).sort((x, y) => (y.version || 0) - (x.version || 0));
                const latest = versions[0];
                const blocked = meta.needs && !R.has[meta.needs];
                return (
                  <li key={meta.type} className="px-5 py-4 flex flex-wrap items-center gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium">
                        {meta.label} {R.has[meta.type] ? <Pill tone="accent">added</Pill> : null}
                      </p>
                      <p className="text-xs text-faint mt-0.5">
                        {d
                          ? `${d.data?.reference || d.number} · ${getBrand(d.data?.brand).label} · ${d.status}${versions.length ? ` · ${versions.length} saved version${versions.length === 1 ? "" : "s"}` : ""}`
                          : latest
                            ? `${latest.source === "linked" ? "Linked from R2" : "Uploaded"} · v${latest.version} · ${latest.name}`
                            : blocked
                              ? NEEDS_TEXT[meta.needs]
                              : "Not added yet"}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {d ? (
                        <>
                          <Button variant="ghost" className="!py-1.5 text-xs" onClick={() => openEditor(d, d.id)}>Open</Button>
                          <Button variant="ghost" className="!py-1.5 text-xs" onClick={() => loadRender().then((m) => m.downloadPdf(d)).catch((e) => showToast(e.message, "error"))}>PDF</Button>
                        </>
                      ) : latest ? (
                        <Button variant="ghost" className="!py-1.5 text-xs" onClick={() => openFile(latest)}>Open file</Button>
                      ) : null}
                      {blocked ? null : (
                        <>
                          {d ? null : generateButtons(meta.type)}
                          <Button variant="ghost" className="!py-1.5 text-xs" onClick={() => setUpload({ file: null, category: meta.category })}>Upload</Button>
                          <Button variant="ghost" className="!py-1.5 text-xs" onClick={() => openLink(undefined, meta.category)}>Link from R2</Button>
                        </>
                      )}
                    </div>
                  </li>
                );
              })}
              <li className="px-5 py-4 flex flex-wrap items-center gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">
                    Invoices {project.documents.some((d) => d.type === "invoice") ? <Pill tone="accent">{project.documents.filter((d) => d.type === "invoice").length} saved</Pill> : null}
                  </p>
                  <p className="text-xs text-faint mt-0.5">
                    Generate itemized billing invoices pre-filled with this client&apos;s quote and paid balance.
                  </p>
                  {project.documents.filter((d) => d.type === "invoice").length ? (
                    <div className="flex flex-wrap gap-2 mt-2">
                      {project.documents.filter((d) => d.type === "invoice").map((inv) => (
                        <button
                          key={inv.id}
                          onClick={() => openEditor(inv, inv.id)}
                          className="text-xs px-2.5 py-1 rounded-md border border-line bg-ink hover:border-accent text-text"
                        >
                          {inv.data?.reference || inv.number} · {inv.status}
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>
                <div className="flex flex-wrap gap-2">
                  {generateButtons("invoice")}
                  <Button variant="ghost" className="!py-1.5 text-xs" onClick={() => setUpload({ file: null, category: "invoice" })}>Upload</Button>
                </div>
              </li>
            </ul>
            <p className="px-5 py-3 text-xs text-faint border-t border-line">
              Each saved, uploaded or linked file becomes the next version (v1, v2…). The contract needs a proposal, and the technical document needs a contract. Anything else can be uploaded as "Other" at any time.
            </p>
          </Card>

          <Card
            title="Files in R2"
            actions={<div className="flex gap-2"><Button variant="ghost" className="!py-1.5 text-xs" onClick={() => openLink()}>Link from R2</Button><Button variant="ghost" className="!py-1.5 text-xs" onClick={() => setUpload({ file: null, category: "" })}>Upload file</Button></div>}
            padded={false}
          >
            {!project.storageReady ? (
              <p className="px-5 pt-4 text-xs text-sand">R2 is not configured on the server yet, so files cannot be stored. See SETUP.md.</p>
            ) : null}
            {docFiles.length === 0 ? (
              <p className="p-5 text-sm text-dim">No files yet. Sent documents and uploads land in <span className="font-mono text-xs">{project.storage_folder}/</span></p>
            ) : (
              <ul className="divide-y divide-line">
                {docFiles.map((f) => (
                  <li key={f.id} className="px-5 py-3 flex items-center gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm truncate">{f.name}</p>
                      <p className="text-xs text-faint">
                        {FILE_CATEGORIES.find((c) => c.value === f.category)?.label || f.category}
                        {f.version ? ` · v${f.version}${f.version === Math.max(...project.files.filter((x) => x.category === f.category).map((x) => x.version || 0)) ? " (latest)" : ""}` : ""}
                        {` · ${f.source === "generated" ? "generated" : f.source === "linked" ? "linked" : "uploaded"} · ${(f.size / 1024).toFixed(0)} KB · ${fmtDate(f.uploaded_at)}`}
                      </p>
                    </div>
                    <button onClick={() => openFile(f)} className="text-xs text-accent">Open</button>
                    <button onClick={() => removeFile(f)} className="text-xs text-red-300">Delete</button>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card
            title="Payments"
            actions={<Button variant="ghost" className="!py-1.5 text-xs" onClick={() => openPayment(R.deposit_paid ? "balance" : "deposit")}>Record payment</Button>}
            padded={false}
          >
            {project.payments.length === 0 ? (
              <p className="p-5 text-sm text-dim">{project.legacy ? "None recorded on purpose: this work was paid before the system, so revenue is untouched." : "No payments yet."}</p>
            ) : (
              <ul className="divide-y divide-line">
                {project.payments.map((p) => (
                  <li key={p.id} className="px-5 py-3 flex flex-wrap items-center gap-x-3 gap-y-1">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium tabular-nums">
                        {money(p.amount)} {p.kind === "production" ? <Pill>pass-through</Pill> : p.stage ? <Pill tone={p.stage === "deposit" ? "sand" : "neutral"}>{p.stage === "full" ? "full payment" : p.stage === "installment" ? "instalment" : p.stage}</Pill> : null}
                      </p>
                      <p className="text-xs text-faint">
                        {fmtDate(p.date)} · {p.method || "—"}{p.reference ? ` · Ref ${p.reference}` : ""}
                      </p>
                    </div>
                    <button onClick={() => makeReceipt(p)} className="text-xs text-accent">{p.receipt_doc_id ? "Receipt" : "Make receipt"}</button>
                    <button onClick={() => removePayment(p)} className="text-xs text-red-300">Delete</button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <div className="space-y-4">
          {project.legacy ? null : <Card title="Money" actions={!project.quote ? <button className="text-xs text-accent" onClick={() => setEditing({ ...project, quote: "", start_date: toInputDate(project.start_date), deadline: toInputDate(project.deadline), maintenance_deadline: toInputDate(project.maintenance_deadline) })}>Set price</button> : null}>
            {!project.quote ? (
              <p className="text-xs text-sand mb-3">No development price yet, so the deposit and balance cannot be worked out. Saving the proposal or contract sets it, or use Set price.</p>
            ) : null}
            <dl className="space-y-2.5 text-sm">
              {[
                ["Development price", project.quote ? money(project.quote) : "Not set"],
                [`Deposit (${pctDep}%)`, project.quote ? `${money(deposit)}${R.deposit_paid ? " ✓ paid" : R.paid ? ` · ${money(R.deposit_remaining)} to go` : ""}` : "—"],
                ["Paid so far", money(project.paid)],
                ["Balance", project.quote ? money(balance) : "—"],
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-3">
                  <dt className="text-dim">{k}</dt>
                  <dd className="tabular-nums text-right">{v}</dd>
                </div>
              ))}
            </dl>
            {project.production_costs.length ? (
              <div className="mt-4 pt-4 border-t border-line">
                <p className="text-xs text-faint mb-2">Production costs (client pays providers)</p>
                {project.production_costs.map((c, i) => (
                  <div key={i} className="flex justify-between text-xs text-dim">
                    <span>{c.item}</span>
                    <span className="tabular-nums">{money(c.amount)} {c.cycle === "monthly" ? "/mo" : c.cycle === "yearly" ? "/yr" : ""}</span>
                  </div>
                ))}
              </div>
            ) : null}
          </Card>}

          <Card title="Client">
            <dl className="space-y-2 text-sm">
              {[
                ["Name", project.client.name],
                ["Company", project.client.company],
                ["Email", project.client.email],
                ["Phone", project.client.phone],
                ["Address", project.client.address],
                ["Source", project.source],
              ]
                .filter(([, v]) => v)
                .map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-3">
                    <dt className="text-dim">{k}</dt>
                    <dd className="text-right break-all">{v}</dd>
                  </div>
                ))}
            </dl>
            {project.description ? <p className="text-sm text-dim mt-4 pt-4 border-t border-line whitespace-pre-wrap">{project.description}</p> : null}
            {project.notes ? <p className="text-sm text-sand/90 mt-4 pt-4 border-t border-line whitespace-pre-wrap">{project.notes}</p> : null}
          </Card>

          <Card title="History">
            <ol className="space-y-2">
              {[...project.status_history].reverse().map((h, i) => (
                <li key={i} className="flex justify-between text-xs">
                  <span>{stage(h.status).label}</span>
                  <span className="text-faint">{fmtDate(h.at)}</span>
                </li>
              ))}
            </ol>
            <Button variant="danger" className="mt-5 w-full text-xs" onClick={remove}>Delete project</Button>
          </Card>
        </div>
      </div>

      <Dialog open={Boolean(editing)} onClose={() => setEditing(null)} title="Edit project" wide footer={<><Button variant="subtle" onClick={() => setEditing(null)}>Cancel</Button><Button onClick={saveLead}>Save</Button></>}>
        {editing ? <LeadForm value={editing} onChange={setEditing} /> : null}
      </Dialog>

      <Dialog
        open={Boolean(payment)}
        onClose={() => setPayment(null)}
        title="Record payment"
        footer={<><Button variant="subtle" onClick={() => setPayment(null)}>Cancel</Button><Button onClick={recordPayment} disabled={busy === "payment"}>{busy === "payment" ? "Saving…" : "Record"}</Button></>}
      >
        {payment ? (
          <div className="space-y-3">
            <Select
              label="What is it for?"
              value={payment.kind}
              onChange={(e) => setPayment({ ...payment, kind: e.target.value })}
              options={[
                { value: "development", label: "Development (Methynix revenue)" },
                { value: "production", label: "Production costs (pass-through to providers, not revenue)" },
              ]}
            />
            {payment.kind === "development" ? (
              <Select
                label="Payment type"
                value={payment.stage}
                onChange={(e) => setPayment({ ...payment, stage: e.target.value, amount: suggest(e.target.value) || payment.amount })}
                options={STAGE_OPTIONS(pctDep)}
              />
            ) : null}
            {payment.kind === "development" && !project.quote ? (
              <Field label="Agreed development price (TZS)" inputMode="numeric" value={payment.price} onChange={(e) => setPayment({ ...payment, price: e.target.value })} hint="Not set on this project yet. Entering it here saves it, so the deposit and balance are worked out correctly." />
            ) : null}
            <div className="grid grid-cols-2 gap-3">
              <Field label="Amount (TZS)" inputMode="numeric" value={payment.amount} onChange={(e) => setPayment({ ...payment, amount: e.target.value })} />
              <Field label="Date" type="date" value={payment.date} onChange={(e) => setPayment({ ...payment, date: e.target.value })} />
              <Field label="Method" value={payment.method} onChange={(e) => setPayment({ ...payment, method: e.target.value })} />
              <Field label="Reference" value={payment.reference} onChange={(e) => setPayment({ ...payment, reference: e.target.value })} placeholder="Transaction ID" />
            </div>
            <Field label="Note" value={payment.note} onChange={(e) => setPayment({ ...payment, note: e.target.value })} />
          </div>
        ) : null}
      </Dialog>

      <Dialog
        open={Boolean(upload)}
        onClose={() => setUpload(null)}
        title="Upload to R2"
        footer={<><Button variant="subtle" onClick={() => setUpload(null)}>Cancel</Button><Button onClick={doUpload} disabled={busy === "upload"}>{busy === "upload" ? "Uploading…" : "Upload"}</Button></>}
      >
        {upload ? (
          <div className="space-y-3">
            <Select label="What kind of document is it?" value={upload.category} onChange={(e) => setUpload({ ...upload, category: e.target.value })} options={[{ value: "", label: "Choose…" }, ...FILE_CATEGORIES]} />
            <input type="file" onChange={(e) => setUpload({ ...upload, file: e.target.files?.[0] || null })} className="block w-full text-sm text-dim file:mr-3 file:px-3 file:py-2 file:rounded-lg file:border-0 file:bg-raised file:text-text" />
            <p className="text-xs text-faint">
              Saved in <span className="font-mono">{project.storage_folder}/</span>. Uploading a signed contract moves the project to Signed.
            </p>
          </div>
        ) : null}
      </Dialog>

      <Dialog
        open={Boolean(maint)}
        onClose={() => setMaint(null)}
        title="Maintenance"
        footer={<><Button variant="subtle" onClick={() => setMaint(null)}>Cancel</Button><Button onClick={saveMaint}>Save</Button></>}
      >
        {maint ? (
          <div className="space-y-3">
            <Field label="Maintenance deadline" type="date" value={maint.date} onChange={(e) => setMaint({ date: e.target.value })} />
            <p className="text-xs text-faint">The project stays in Maintenance until you end it. You get reminder emails before this date; once it passes, set a new one to renew.</p>
          </div>
        ) : null}
      </Dialog>

      <Dialog
        open={Boolean(link)}
        onClose={() => setLink(null)}
        title="Link files already in R2"
        footer={<><Button variant="subtle" onClick={() => setLink(null)}>Cancel</Button><Button onClick={doLink} disabled={busy === "link"}>{busy === "link" ? "Linking…" : "Link selected"}</Button></>}
      >
        {link ? (
          <div className="space-y-3">
            <div className="flex gap-2">
              <input value={link.prefix} onChange={(e) => setLink({ ...link, prefix: e.target.value })} className="flex-1 bg-surface border border-line px-3 py-2 rounded-lg text-sm outline-none focus:border-accent font-mono" aria-label="R2 folder" />
              <Button variant="ghost" onClick={() => openLink(link.prefix, link.preset)}>Browse</Button>
            </div>
            {!link.items ? <p className="text-sm text-dim">Loading…</p> : link.items.length === 0 ? (
              <p className="text-sm text-dim">No unlinked files under this folder. Type another folder above to look elsewhere in the bucket.</p>
            ) : (
              <ul className="divide-y divide-line max-h-72 overflow-y-auto rounded-lg border border-line">
                {link.items.map((o) => (
                  <li key={o.key} className="px-3 py-2 flex items-center gap-3">
                    <input type="checkbox" checked={Boolean(link.picked[o.key])} onChange={(e) => setLink({ ...link, picked: { ...link.picked, [o.key]: e.target.checked ? { category: link.preset || "" } : false } })} />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm truncate">{o.key.split("/").pop()}</p>
                      <p className="text-[11px] text-faint truncate">{o.key} · {(o.size / 1024).toFixed(0)} KB</p>
                    </div>
                    {link.picked[o.key] ? (
                      <select value={link.picked[o.key].category} onChange={(e) => setLink({ ...link, picked: { ...link.picked, [o.key]: { category: e.target.value } } })} className={`bg-surface border rounded-lg px-2 py-1 text-xs ${link.picked[o.key].category ? "border-line" : "border-sand"}`}>
                        <option value="">Type…</option>
                        {FILE_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                      </select>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
            <p className="text-xs text-faint">Pick what each file is (proposal, contract, technical document or other). Proposal, contract and technical files count as added and become the next version. Nothing is uploaded again.</p>
          </div>
        ) : null}
      </Dialog>

      <Dialog
        open={Boolean(mail)}
        onClose={() => setMail(null)}
        title="Email the client"
        footer={<><Button variant="subtle" onClick={() => setMail(null)}>Cancel</Button><Button onClick={doMail} disabled={busy === "mail"}>{busy === "mail" ? "Sending…" : "Send email"}</Button></>}
      >
        {mail ? (
          <div className="space-y-3">
            <Field label="To" value={mail.to} onChange={(e) => setMail({ ...mail, to: e.target.value })} placeholder="client@email.com" />
            <Field label="Subject" value={mail.subject} onChange={(e) => setMail({ ...mail, subject: e.target.value })} />
            <textarea value={mail.message} rows={7} onChange={(e) => setMail({ ...mail, message: e.target.value })} className="w-full bg-surface border border-line px-3 py-2.5 rounded-lg text-sm outline-none focus:border-accent resize-y" />
            <div>
              <p className="text-xs text-faint mb-1.5">Attach files from this project (read from R2)</p>
              {docFiles.length === 0 ? <p className="text-xs text-dim">No files on this project yet. Link or upload some first.</p> : (
                <ul className="max-h-40 overflow-y-auto space-y-1">
                  {docFiles.map((f) => (
                    <li key={f.id}>
                      <label className="flex items-center gap-2 text-sm cursor-pointer">
                        <input type="checkbox" checked={Boolean(mail.ids[f.id])} onChange={(e) => setMail({ ...mail, ids: { ...mail.ids, [f.id]: e.target.checked } })} />
                        <span className="truncate">{f.name}</span>
                        <span className="text-xs text-faint">{(f.size / 1024).toFixed(0)} KB</span>
                      </label>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <p className="text-xs text-faint">Sending this never changes the project stage or any money figures.</p>
          </div>
        ) : null}
      </Dialog>

      {project.documents.length === 0 && project.payments.length === 0 && docFiles.length === 0 ? (
        <div className="mt-4"><Empty>Tip: generate the proposal as Methynix or Kaspa above. It pre-fills from this project.</Empty></div>
      ) : null}
    </>
  );
};
