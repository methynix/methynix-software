import { Modal } from "./Modal";

// Replaces window.confirm with the site's own popup.
export const ConfirmModal = ({ open, title = "Are you sure?", message, confirmLabel = "Delete", busy = false, onConfirm, onCancel }) => (
  <Modal
    isOpen={open}
    onClose={busy ? () => {} : onCancel}
    title={title}
    footer={
      <>
        <button onClick={onCancel} disabled={busy} className="px-4 py-2.5 rounded-lg border border-line text-dim hover:text-text transition-colors">
          Cancel
        </button>
        <button onClick={onConfirm} disabled={busy} className="px-4 py-2.5 rounded-lg bg-red-500/90 text-white font-medium hover:bg-red-500 transition-colors disabled:opacity-50">
          {busy ? "Working…" : confirmLabel}
        </button>
      </>
    }
  >
    {message}
  </Modal>
);
