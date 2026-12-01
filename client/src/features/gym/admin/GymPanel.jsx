import { useCallback, useEffect, useState } from "react";
import { gymAdminApi } from "../gymApi";
import { fileToBase64 } from "../../../api/adminApi";
import { useUI } from "../../../context/UIContext";
import { ImageUpload } from "../../../components/ui/ImageUpload";
import { Card, Button, Dialog, Field, Select, Pill, Empty, fmtDate } from "../../../pages/admin/ui";
import { TRACKS, KINDS, KINDS_BY_TRACK, BOOK_STATUS } from "../constants";
import { Markdown } from "../Markdown";

const blank = () => ({
  track: "math", kind: "explorable", title: "", slug: "", summary: "", body: "", cover_url: "", tags: "",
  repo_url: "", demo: { type: "none", url: "", label: "" }, author: "", book_status: "", published: false, featured: false, order: 0,
});

const toForm = (e) => ({ ...e, tags: (e.tags || []).join(", "), demo: { ...e.demo } });

// Dashboard side of the Programming Gym (Website → Gym).
export const GymPanel = () => {
  const { showToast } = useUI();
  const [items, setItems] = useState(null);
  const [form, setForm] = useState(null);
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState("");

  const load = useCallback(() => gymAdminApi.list().then(setItems).catch((e) => showToast(e.message, "error")), [showToast]);
  useEffect(() => { load(); }, [load]);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const setTrack = (track) => setForm({ ...form, track, kind: KINDS_BY_TRACK[track][0] });
  const setDemo = (k, v) => setForm({ ...form, demo: { ...form.demo, [k]: v } });

  const save = async () => {
    setBusy("save");
    try {
      const body = { ...form, order: Number(form.order) || 0 };
      if (form.id) await gymAdminApi.update(form.id, body);
      else await gymAdminApi.create(body);
      setForm(null);
      setPreview(false);
      await load();
      showToast("Gym entry saved.");
    } catch (e) {
      showToast(e.message, "error");
    } finally {
      setBusy("");
    }
  };

  const togglePublished = async (e) => {
    try {
      await gymAdminApi.update(e.id, { published: !e.published });
      load();
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  const remove = async () => {
    if (!window.confirm(`Delete "${form.title}"? Uploaded demo files stay in R2.`)) return;
    await gymAdminApi.remove(form.id);
    setForm(null);
    load();
  };

  // Upload an Emscripten build (.html + .js + .wasm + .data...). The .html
  // becomes the demo page.
  const uploadDemo = async (files) => {
    const list = [...files];
    if (!list.length) return;
    if (!form.slug) return showToast("Save the entry once first, then upload its demo files.", "error");
    setBusy("demo");
    try {
      let page = "";
      for (const file of list) {
        const r = await gymAdminApi.uploadDemoFile({ slug: form.slug, filename: file.name, data: await fileToBase64(file) });
        if (/\.html?$/i.test(file.name)) page = r.url;
      }
      if (page) setForm((f) => ({ ...f, demo: { ...f.demo, type: "embed", url: page } }));
      showToast(page ? "Demo uploaded. Save the entry to publish it." : `${list.length} file(s) uploaded.`);
    } catch (e) {
      showToast(e.message, "error");
    } finally {
      setBusy("");
    }
  };

  if (!items) return <p className="text-sm text-dim">Loading…</p>;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <p className="text-sm text-dim max-w-xl">
          Entries for the Programming Gym at <span className="font-mono">/gym</span>. Math entries can be an explorable, note, experiment or book; C entries are projects.
        </p>
        <div className="flex gap-2">
          <a href="/gym" target="_blank" rel="noopener noreferrer" className="px-3.5 py-2 rounded-lg text-sm border border-line text-dim hover:text-text">Open the Gym ↗</a>
          <Button onClick={() => setForm(blank())}>New entry</Button>
        </div>
      </div>

      {items.length === 0 ? (
        <Empty>No Gym entries yet. Add your first note, explorable or C project.</Empty>
      ) : (
        <Card padded={false}>
          <ul className="divide-y divide-line">
            {items.map((e) => (
              <li key={e.id} className="px-5 py-3.5 flex flex-wrap items-center gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium truncate">{e.title}</p>
                  <p className="text-xs text-faint mt-0.5">
                    {e.track === "math" ? "Math" : "C"} · {KINDS[e.kind]?.label} · <span className="font-mono">/gym/{e.slug}</span> · {fmtDate(e.updated_at)}
                  </p>
                </div>
                {e.featured ? <Pill tone="sand">featured</Pill> : null}
                {e.demo.type !== "none" ? <Pill tone="accent">demo</Pill> : null}
                <button onClick={() => togglePublished(e)} className={`text-xs ${e.published ? "text-accent" : "text-faint"}`}>
                  {e.published ? "Published" : "Draft"}
                </button>
                <button onClick={() => setForm(toForm(e))} className="text-xs text-dim hover:text-text">Edit</button>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Dialog
        open={Boolean(form)}
        onClose={() => { setForm(null); setPreview(false); }}
        title={form?.id ? "Edit Gym entry" : "New Gym entry"}
        wide
        footer={
          <>
            {form?.id ? <Button variant="danger" onClick={remove}>Delete</Button> : null}
            <Button variant="subtle" onClick={() => setForm(null)}>Cancel</Button>
            <Button onClick={save} disabled={busy === "save"}>{busy === "save" ? "Saving…" : "Save"}</Button>
          </>
        }
      >
        {form ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Select label="Track" value={form.track} onChange={(e) => setTrack(e.target.value)} options={TRACKS.map((t) => ({ value: t.key, label: t.label }))} />
              <Select label="Kind" value={form.kind} onChange={set("kind")} options={KINDS_BY_TRACK[form.track].map((k) => ({ value: k, label: KINDS[k].label }))} />
              <Field label="Title" value={form.title} onChange={set("title")} className="sm:col-span-2" placeholder="Qubits and the Bloch sphere" />
              {form.id ? <Field label="Address" value={form.slug} onChange={set("slug")} hint="methynix.com/gym/…" className="sm:col-span-2" /> : null}
              <Field label="Short summary" type="textarea" value={form.summary} onChange={set("summary")} className="sm:col-span-2" hint="Shown on the card. One or two sentences." />
            </div>

            {form.kind === "book" ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Field label="Author" value={form.author} onChange={set("author")} />
                <Select label="Reading status" value={form.book_status} onChange={set("book_status")} options={BOOK_STATUS} />
              </div>
            ) : null}

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-xs text-dim">Write-up (Markdown; maths between $…$ and $$…$$)</span>
                <button type="button" onClick={() => setPreview(!preview)} className="text-xs text-accent">{preview ? "Edit" : "Preview"}</button>
              </div>
              {preview ? (
                <div className="rounded-lg border border-line bg-ink p-4 min-h-[200px]"><Markdown>{form.body}</Markdown></div>
              ) : (
                <textarea
                  value={form.body}
                  onChange={set("body")}
                  rows={12}
                  placeholder={"## The idea\n\nA qubit is a vector $|\\psi\\rangle = \\alpha|0\\rangle + \\beta|1\\rangle$ …"}
                  className="w-full bg-surface border border-line px-3 py-2.5 rounded-lg text-sm font-mono outline-none focus:border-accent resize-y"
                />
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field label="Tags" value={form.tags} onChange={set("tags")} placeholder="quantum, linear-algebra" hint="Comma separated." />
              <Field label="GitHub repository" value={form.repo_url} onChange={set("repo_url")} placeholder="https://github.com/…" />
            </div>

            <ImageUpload label="Cover image (optional)" value={form.cover_url} onChange={(url) => setForm({ ...form, cover_url: url })} folder="methynix-website (new)" />

            <div className="rounded-xl border border-line p-4 space-y-3">
              <p className="text-sm font-medium">Live demo</p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <Select
                  label="Type"
                  value={form.demo.type}
                  onChange={(e) => setDemo("type", e.target.value)}
                  options={[{ value: "none", label: "No demo" }, { value: "embed", label: "Runs on the page" }, { value: "link", label: "Link to a demo" }]}
                />
                {form.demo.type !== "none" ? <Field label="Demo link" value={form.demo.url} onChange={(e) => setDemo("url", e.target.value)} placeholder="https://…" className="sm:col-span-2" /> : null}
                {form.demo.type !== "none" ? <Field label="Button text" value={form.demo.label} onChange={(e) => setDemo("label", e.target.value)} placeholder="Run the demo" /> : null}
              </div>
              {form.demo.type === "embed" ? (
                <div>
                  <input type="file" multiple accept=".html,.js,.mjs,.wasm,.data,.json,.css,.png,.jpg,.svg" onChange={(e) => { uploadDemo(e.target.files); e.target.value = ""; }} disabled={busy === "demo"} className="block w-full text-sm text-dim file:mr-3 file:px-3 file:py-2 file:rounded-lg file:border-0 file:bg-raised file:text-text" />
                  <p className="text-xs text-faint mt-1.5">
                    {busy === "demo" ? "Uploading…" : form.slug ? "Choose every file of the build at once (.html, .js, .wasm, .data). The .html becomes the demo page." : "Save the entry once first, then upload its demo files here."}
                  </p>
                </div>
              ) : null}
            </div>

            <div className="grid grid-cols-3 gap-3 items-end">
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.published} onChange={(e) => setForm({ ...form, published: e.target.checked })} /> Published</label>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.featured} onChange={(e) => setForm({ ...form, featured: e.target.checked })} /> Featured</label>
              <Field label="Order" inputMode="numeric" value={form.order} onChange={set("order")} hint="Lower first" />
            </div>
          </div>
        ) : null}
      </Dialog>
    </>
  );
};
