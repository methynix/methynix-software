import { useEffect, useState } from "react";
import apiClient from "../../api/apiClient";
import { useUI } from "../../context/UIContext";
import { Input } from "../../components/ui/Input";
import { ImageUpload } from "../../components/ui/ImageUpload";
import { PageHeader } from "./ui";
import { ConfirmModal } from "../../components/ui/ConfirmModal";
import { VideoUpload } from "../../components/ui/VideoUpload";
import { GymPanel } from "../../features/gym/admin/GymPanel";

// The public website: What's new posts, the Work portfolio and maintenance mode.
const TABS = ["What's new", "Work", "Animation", "Gym", "Site"];

const emptyPost = { title: "", body: "", image_url: "", notify: false };
const emptyProject = { name: "", type: "web", summary: "", url: "", image_url: "" };

// Shared by the three panels: which row is being edited and which is awaiting
// a delete confirmation.
const useRowActions = ({ path, load, showToast, noun }) => {
  const [pendingDelete, setPendingDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const confirmDelete = async () => {
    setDeleting(true);
    try {
      await apiClient.delete(`/admin/${path}/${pendingDelete.id}`);
      await load();
      showToast(`${noun} removed.`);
      setPendingDelete(null);
    } catch (err) {
      showToast(err.response?.data?.message || err.message, "error");
    } finally {
      setDeleting(false);
    }
  };
  return { pendingDelete, setPendingDelete, deleting, confirmDelete };
};

const RowButtons = ({ onEdit, onDelete }) => (
  <div className="flex items-center gap-3 shrink-0 text-sm">
    <button onClick={onEdit} className="text-accent hover:underline">Edit</button>
    <button onClick={onDelete} className="text-red-300 hover:text-red-200">Delete</button>
  </div>
);

const CancelEdit = ({ onClick }) => (
  <button type="button" onClick={onClick} className="w-full py-2.5 rounded-lg border border-line text-dim hover:text-text transition-colors">
    Cancel editing
  </button>
);

const PostsPanel = ({ showToast }) => {
  const [posts, setPosts] = useState([]);
  const [form, setForm] = useState(emptyPost);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);

  const load = () => apiClient.get("/posts").then((r) => setPosts(r.data.data || []));
  useEffect(() => { load(); }, []);
  const rows = useRowActions({ path: "posts", load, showToast, noun: "Update" });
  const edit = (p) => { setEditingId(p.id); setForm({ title: p.title, body: p.body, image_url: p.image_url || "", notify: false }); window.scrollTo({ top: 0, behavior: "smooth" }); };
  const reset = () => { setEditingId(null); setForm(emptyPost); };

  const create = async (e) => {
    e.preventDefault();
    if (!form.title.trim() || !form.body.trim()) {
      showToast("Add a title and some text.", "error");
      return;
    }
    setSaving(true);
    try {
      if (editingId) await apiClient.patch(`/admin/posts/${editingId}`, form);
      else await apiClient.post("/admin/posts", form);
      reset();
      await load();
      showToast(editingId ? "Update saved." : "Update published.");
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
      <form onSubmit={create} className="rounded-2xl border border-line bg-surface p-6 space-y-4 h-fit">
        <h2 className="font-display text-xl font-semibold">{editingId ? "Edit update" : "Post an update"}</h2>
        <Input label="Title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="We launched a new site" />
        <Input label="Text" type="textarea" value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} placeholder="What happened, in a sentence or two." />
        <ImageUpload
          label="News cover image (optional)"
          value={form.image_url}
          onChange={(url) => setForm({ ...form, image_url: url })}
          folder="methynix-website (new)"
          hint="Select an image from your computer to store in your Cloudflare R2 bucket."
        />
        {!editingId ? (
          <label className="flex items-center gap-2 text-sm text-dim cursor-pointer">
            <input type="checkbox" checked={form.notify} onChange={(e) => setForm({ ...form, notify: e.target.checked })} />
            Also email this to everyone interested
          </label>
        ) : null}
        <button type="submit" disabled={saving} className="w-full py-3 rounded-lg bg-accent text-accentInk font-medium hover:bg-accentDeep hover:text-text transition-colors disabled:opacity-50">
          {saving ? "Saving…" : editingId ? "Save changes" : "Publish update"}
        </button>
        {editingId ? <CancelEdit onClick={reset} /> : null}
      </form>

      <div>
        <h2 className="font-display text-xl font-semibold mb-4">Published updates</h2>
        {posts.length === 0 ? (
          <p className="text-dim text-sm">Nothing published yet.</p>
        ) : (
          <div className="space-y-3">
            {posts.map((p) => (
              <div key={p.id} className="rounded-xl border border-line bg-surface p-4 flex items-start justify-between gap-4">
                <div>
                  <p className="font-medium">{p.title}</p>
                  <p className="text-sm text-dim line-clamp-2 mt-1">{p.body}</p>
                </div>
                <RowButtons onEdit={() => edit(p)} onDelete={() => rows.setPendingDelete({ id: p.id, name: p.title })} />
              </div>
            ))}
          </div>
        )}
      </div>
      <ConfirmModal open={Boolean(rows.pendingDelete)} busy={rows.deleting} message={`Delete the update "${rows.pendingDelete?.name}"? This cannot be undone.`} onConfirm={rows.confirmDelete} onCancel={() => rows.setPendingDelete(null)} />
    </div>
  );
};

const ProjectsPanel = ({ showToast }) => {
  const [projects, setProjects] = useState([]);
  const [form, setForm] = useState(emptyProject);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);

  const load = () => apiClient.get("/projects").then((r) => setProjects(r.data.data || []));
  useEffect(() => { load(); }, []);
  const rows = useRowActions({ path: "projects", load, showToast, noun: "Project" });
  const edit = (p) => { setEditingId(p.id); setForm({ name: p.name, type: p.type || "web", summary: p.summary || "", url: p.url || "", image_url: p.image_url || "" }); window.scrollTo({ top: 0, behavior: "smooth" }); };
  const reset = () => { setEditingId(null); setForm(emptyProject); };

  const create = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) {
      showToast("Add a project name.", "error");
      return;
    }
    setSaving(true);
    try {
      if (editingId) await apiClient.patch(`/admin/projects/${editingId}`, form);
      else await apiClient.post("/admin/projects", form);
      reset();
      await load();
      showToast(editingId ? "Project saved." : "Project added.");
    } catch (err) {
      showToast(err.message, "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
      <form onSubmit={create} className="rounded-2xl border border-line bg-surface p-6 space-y-4 h-fit">
        <h2 className="font-display text-xl font-semibold">{editingId ? "Edit project" : "Add a project"}</h2>
        <Input label="Project name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Mwananchi Retail" />
        <label className="flex flex-col gap-2">
          <span className="text-xs font-medium text-dim">Type</span>
          <select
            value={form.type}
            onChange={(e) => setForm({ ...form, type: e.target.value })}
            className="bg-ink border border-line p-3.5 rounded-lg text-text outline-none focus:border-accent transition-colors"
          >
            <option value="web">Website</option>
            <option value="mobile">Mobile app</option>
            <option value="desktop">Desktop app</option>
          </select>
        </label>
        <Input label="One-line summary" value={form.summary} onChange={(e) => setForm({ ...form, summary: e.target.value })} placeholder="A booking site for a clinic." />
        <Input label="Live link (optional)" value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} placeholder="https://..." />
        <ImageUpload
          label="Thumbnail image (optional)"
          value={form.image_url}
          onChange={(url) => setForm({ ...form, image_url: url })}
          folder="methynix-website (new)"
          hint="Select a project screenshot or cover from your computer to store in your Cloudflare R2 bucket."
        />
        <button type="submit" disabled={saving} className="w-full py-3 rounded-lg bg-accent text-accentInk font-medium hover:bg-accentDeep hover:text-text transition-colors disabled:opacity-50">
          {saving ? "Saving…" : editingId ? "Save changes" : "Add project"}
        </button>
        {editingId ? <CancelEdit onClick={reset} /> : null}
      </form>

      <div>
        <h2 className="font-display text-xl font-semibold mb-4">Your projects</h2>
        {projects.length === 0 ? (
          <p className="text-dim text-sm">No projects yet.</p>
        ) : (
          <div className="space-y-3">
            {projects.map((p) => (
              <div key={p.id} className="rounded-xl border border-line bg-surface p-4 flex items-start justify-between gap-4">
                <div>
                  <p className="font-medium">{p.name}</p>
                  <p className="text-sm text-dim mt-1">{p.summary}</p>
                </div>
                <RowButtons onEdit={() => edit(p)} onDelete={() => rows.setPendingDelete({ id: p.id, name: p.name })} />
              </div>
            ))}
          </div>
        )}
      </div>
      <ConfirmModal open={Boolean(rows.pendingDelete)} busy={rows.deleting} message={`Delete the project "${rows.pendingDelete?.name}"? This cannot be undone.`} onConfirm={rows.confirmDelete} onCancel={() => rows.setPendingDelete(null)} />
    </div>
  );
};

const emptyAnim = { title: "", summary: "", thumbnail_url: "", video_url: "", youtube_url: "" };

const AnimationPanel = ({ showToast }) => {
  const [items, setItems] = useState([]);
  const [form, setForm] = useState(emptyAnim);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);

  const load = () => apiClient.get("/animations").then((r) => setItems(r.data.data || []));
  useEffect(() => { load(); }, []);
  const rows = useRowActions({ path: "animations", load, showToast, noun: "Animation" });
  const edit = (a) => { setEditingId(a.id); setForm({ title: a.title, summary: a.summary || "", thumbnail_url: a.thumbnail_url || "", video_url: a.video_url || "", youtube_url: a.youtube_url || "" }); window.scrollTo({ top: 0, behavior: "smooth" }); };
  const reset = () => { setEditingId(null); setForm(emptyAnim); };

  const create = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) return showToast("Add a title.", "error");
    if (!form.video_url && !form.youtube_url.trim()) return showToast("Upload a video or paste a YouTube link.", "error");
    setSaving(true);
    try {
      if (editingId) await apiClient.patch(`/admin/animations/${editingId}`, form);
      else await apiClient.post("/admin/animations", form);
      reset();
      await load();
      showToast(editingId ? "Animation saved." : "Animation published.");
    } catch (err) {
      showToast(err.response?.data?.message || err.message, "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
      <form onSubmit={create} className="rounded-2xl border border-line bg-surface p-6 space-y-4 h-fit">
        <h2 className="font-display text-xl font-semibold">{editingId ? "Edit animation" : "Add an animation"}</h2>
        <Input label="Title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Brand advert for Mwananchi Retail" />
        <Input label="One-line summary (optional)" value={form.summary} onChange={(e) => setForm({ ...form, summary: e.target.value })} placeholder="30-second launch spot." />
        <ImageUpload
          label="Thumbnail"
          value={form.thumbnail_url}
          onChange={(url) => setForm({ ...form, thumbnail_url: url })}
          folder="methynix-website (new)/animation"
          hint="A 16:9 frame from the video works best."
        />
        <VideoUpload label="Video file" value={form.video_url} onChange={(url) => setForm({ ...form, video_url: url })} />
        <Input label="YouTube link (optional)" value={form.youtube_url} onChange={(e) => setForm({ ...form, youtube_url: e.target.value })} placeholder="https://youtu.be/..." />
        <p className="text-xs text-faint">Add a video file, a YouTube link, or both. With both, visitors play the file and get a YouTube link.</p>
        <button type="submit" disabled={saving} className="w-full py-3 rounded-lg bg-accent text-accentInk font-medium hover:bg-accentDeep hover:text-text transition-colors disabled:opacity-50">
          {saving ? "Saving…" : editingId ? "Save changes" : "Publish animation"}
        </button>
        {editingId ? <CancelEdit onClick={reset} /> : null}
      </form>

      <div>
        <h2 className="font-display text-xl font-semibold mb-4">Published animations</h2>
        {items.length === 0 ? (
          <p className="text-dim text-sm">Nothing published yet.</p>
        ) : (
          <div className="space-y-3">
            {items.map((a) => (
              <div key={a.id} className="rounded-xl border border-line bg-surface p-4 flex items-center gap-4">
                {a.thumbnail_url ? <img src={a.thumbnail_url} alt="" className="w-24 aspect-video object-cover rounded-lg shrink-0" /> : <div className="w-24 aspect-video rounded-lg bg-raised shrink-0" />}
                <div className="min-w-0 flex-1">
                  <p className="font-medium truncate">{a.title}</p>
                  <p className="text-xs text-faint mt-1">{[a.video_url && "Video", a.youtube_url && "YouTube"].filter(Boolean).join(" + ")}</p>
                </div>
                <RowButtons onEdit={() => edit(a)} onDelete={() => rows.setPendingDelete({ id: a.id, name: a.title })} />
              </div>
            ))}
          </div>
        )}
      </div>
      <ConfirmModal open={Boolean(rows.pendingDelete)} busy={rows.deleting} message={`Delete the animation "${rows.pendingDelete?.name}"? The video file stays in R2.`} onConfirm={rows.confirmDelete} onCancel={() => rows.setPendingDelete(null)} />
    </div>
  );
};

const SitePanel = ({ showToast }) => {
  const [maintenance, setMaintenance] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    apiClient.get("/site/status").then((r) => {
      setMaintenance(Boolean(r.data.maintenance));
      setLoaded(true);
    });
  }, []);

  const toggle = async () => {
    const next = !maintenance;
    try {
      await apiClient.patch("/admin/site", { maintenance: next });
      setMaintenance(next);
      showToast(next ? "Maintenance mode is on." : "Site is live again.");
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  return (
    <div className="rounded-2xl border border-line bg-surface p-7 max-w-xl">
      <h2 className="font-display text-xl font-semibold">Maintenance mode</h2>
      <p className="text-dim mt-2 leading-relaxed">
        When this is on, visitors see a short maintenance message instead of the
        site. You can still sign in here. Use it while you make big changes.
      </p>
      <div className="mt-6 flex items-center justify-between rounded-xl border border-line bg-ink p-4">
        <div>
          <p className="font-medium">Public site</p>
          <p className="text-sm text-dim">{loaded ? (maintenance ? "Showing maintenance message" : "Live and visible") : "Checking…"}</p>
        </div>
        <button
          onClick={toggle}
          disabled={!loaded}
          className={`px-5 py-2.5 rounded-lg font-medium transition-colors ${
            maintenance ? "bg-sand text-ink hover:opacity-90" : "bg-accent text-accentInk hover:bg-accentDeep hover:text-text"
          }`}
        >
          {maintenance ? "Turn off" : "Turn on"}
        </button>
      </div>
    </div>
  );
};

export const Website = () => {
  const { showToast } = useUI();
  const [tab, setTab] = useState(TABS[0]);

  return (
    <>
      <PageHeader title="Website" subtitle="What visitors see on methynix.com." />
      <div className="flex flex-wrap gap-1 rounded-xl border border-line bg-surface p-1 w-fit mb-6">
        {TABS.map((t) => (
          <button key={t} onClick={() => setTab(t)} className={`px-4 py-2 rounded-lg text-sm ${tab === t ? "bg-raised text-text" : "text-dim hover:text-text"}`}>
            {t}
          </button>
        ))}
      </div>
      {tab === "What's new" ? <PostsPanel showToast={showToast} /> : null}
      {tab === "Work" ? <ProjectsPanel showToast={showToast} /> : null}
      {tab === "Animation" ? <AnimationPanel showToast={showToast} /> : null}
      {tab === "Gym" ? <GymPanel /> : null}
      {tab === "Site" ? <SitePanel showToast={showToast} /> : null}
    </>
  );
};
