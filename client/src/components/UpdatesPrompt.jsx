import { useEffect, useState } from "react";
import apiClient from "../api/apiClient";
import { Modal } from "./ui/Modal";
import { Input } from "./ui/Input";

const KEY = "mx_updates_prompt";
const QUIET_DAYS = 14;
export const openUpdatesPrompt = () => window.dispatchEvent(new Event("mx:open-updates"));

const quiet = () => {
  try {
    const t = Number(localStorage.getItem(KEY));
    return t && Date.now() - t < QUIET_DAYS * 86400000;
  } catch {
    return false;
  }
};
const remember = () => {
  try { localStorage.setItem(KEY, String(Date.now())); } catch { /* private mode */ }
};

// "Interested in us?" popup. Opens itself a few seconds after the page loads
// (unless the visitor already answered recently) and whenever
// openUpdatesPrompt() is called from a button.
export const UpdatesPrompt = ({ source, delay = 6000 }) => {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: "", email: "", website: "" });
  const [state, setState] = useState("idle"); // idle | sending | done
  const [error, setError] = useState("");

  useEffect(() => {
    const timer = quiet() ? null : setTimeout(() => setOpen(true), delay);
    const manual = () => { setState("idle"); setOpen(true); };
    window.addEventListener("mx:open-updates", manual);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("mx:open-updates", manual);
    };
  }, [delay]);

  const close = () => { remember(); setOpen(false); };

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setState("sending");
    try {
      await apiClient.post("/people/subscribe", { ...form, source });
      remember();
      setState("done");
    } catch (err) {
      setError(err.response?.data?.message || "Could not sign you up. Please try again.");
      setState("idle");
    }
  };

  return (
    <Modal isOpen={open} onClose={close} title={state === "done" ? "You are on the list" : "Interested in us?"}>
      {state === "done" ? (
        <>
          <p>Thank you. We will send you news about our work, new projects and animation now and then.</p>
          <button onClick={close} className="mt-6 w-full py-3 rounded-lg bg-accent text-accentInk font-medium hover:bg-accentDeep hover:text-text transition-colors">
            Close
          </button>
        </>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <p>Let us give you updates about our company. Leave your name and email and we will keep you posted.</p>
          <Input label="Your name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required maxLength={80} autoComplete="name" />
          <Input label="Email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required autoComplete="email" />
          {/* Honeypot: hidden from people, filled in by bots. */}
          <input tabIndex={-1} autoComplete="off" aria-hidden="true" value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} className="hidden" />
          {error ? <p className="text-sm text-red-300">{error}</p> : null}
          <button type="submit" disabled={state === "sending"} className="w-full py-3 rounded-lg bg-accent text-accentInk font-medium hover:bg-accentDeep hover:text-text transition-colors disabled:opacity-50">
            {state === "sending" ? "Signing you up…" : "Send me updates"}
          </button>
          <button type="button" onClick={close} className="w-full py-2 text-sm text-dim hover:text-text">
            No thanks
          </button>
        </form>
      )}
    </Modal>
  );
};
