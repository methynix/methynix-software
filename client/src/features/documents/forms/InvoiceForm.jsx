import { Input } from "../../../components/ui/Input";
import { SignaturePad } from "../SignaturePad";
import { toNumber, formatTZS, amountInWords } from "../format";
import { computeInvoiceTotals } from "../invoiceMath";

export const InvoiceForm = ({ value, onChange }) => {
  const d = value.data || {};
  const items = Array.isArray(d.items) && d.items.length ? d.items : [{ description: "", quantity: "1", unitPrice: "" }];
  const totals = computeInvoiceTotals({ ...d, items });

  const patchData = (partial) => {
    const nextData = { ...d, items, ...partial };
    const nextTotals = computeInvoiceTotals(nextData);
    nextData.amountInWords = amountInWords(nextTotals.balanceDue || nextTotals.grandTotal);
    onChange({ ...value, title: nextData.projectTitle || value.title, data: nextData, total: nextTotals.grandTotal });
  };

  const patchClient = (partial) => onChange({ ...value, client: { ...value.client, ...partial } });

  const updateItem = (idx, field, val) => {
    const nextItems = items.map((item, i) => (i === idx ? { ...item, [field]: val } : item));
    patchData({ items: nextItems });
  };

  const addItem = () => patchData({ items: [...items, { description: "", quantity: "1", unitPrice: "" }] });
  const removeItem = (idx) => {
    if (items.length <= 1) return;
    patchData({ items: items.filter((_, i) => i !== idx) });
  };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Input label="Invoice Reference" value={d.reference || ""} onChange={(e) => patchData({ reference: e.target.value })} placeholder="Auto-assigned on save" />
        <Input label="Issue Date" type="date" value={d.date || ""} onChange={(e) => patchData({ date: e.target.value })} />
        <Input label="Due Date" type="date" value={d.dueDate || ""} onChange={(e) => patchData({ dueDate: e.target.value })} />
      </div>

      <Input label="Project / Billing Title" value={d.projectTitle || ""} onChange={(e) => patchData({ projectTitle: e.target.value })} placeholder="e.g. Company Website & Management Portal" />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Input label="Bill To (Client / Company)" value={value.client.name || ""} onChange={(e) => patchClient({ name: e.target.value })} placeholder="Client or organization name" />
        <Input label="Client Email" value={value.client.email || ""} onChange={(e) => patchClient({ email: e.target.value })} placeholder="client@company.com" />
        <Input label="Client Phone" value={value.client.phone || ""} onChange={(e) => patchClient({ phone: e.target.value })} placeholder="+255 ..." />
        <Input label="Client Address" value={value.client.address || ""} onChange={(e) => patchClient({ address: e.target.value })} placeholder="City, Country" />
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-dim">Line Items (TZS)</span>
          <button type="button" onClick={addItem} className="text-xs text-accent hover:underline">+ Add item</button>
        </div>
        <div className="space-y-2">
          {items.map((item, idx) => {
            const lineTotal = Math.max(toNumber(item.quantity), 0) * Math.max(toNumber(item.unitPrice), 0);
            return (
              <div key={idx} className="grid grid-cols-1 sm:grid-cols-[1fr_84px_140px_120px_32px] gap-2 items-center rounded-lg border border-line bg-ink/50 p-2.5">
                <input
                  value={item.description}
                  onChange={(e) => updateItem(idx, "description", e.target.value)}
                  placeholder="Service or deliverable description"
                  className="bg-ink border border-line rounded-lg px-3 py-2 text-sm text-text outline-none focus:border-accent"
                />
                <input
                  inputMode="decimal"
                  value={item.quantity}
                  onChange={(e) => updateItem(idx, "quantity", e.target.value)}
                  placeholder="Qty"
                  className="bg-ink border border-line rounded-lg px-2.5 py-2 text-sm text-text text-right outline-none focus:border-accent"
                />
                <input
                  inputMode="numeric"
                  value={item.unitPrice}
                  onChange={(e) => updateItem(idx, "unitPrice", e.target.value)}
                  placeholder="Unit price"
                  className="bg-ink border border-line rounded-lg px-2.5 py-2 text-sm text-text text-right outline-none focus:border-accent"
                />
                <span className="text-sm font-medium tabular-nums text-right pr-1">TZS {formatTZS(lineTotal)}</span>
                <button
                  type="button"
                  onClick={() => removeItem(idx)}
                  disabled={items.length <= 1}
                  className="text-xs text-red-300 disabled:opacity-30 text-center"
                  title="Remove line"
                >
                  ✕
                </button>
              </div>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Input label="Discount (TZS)" inputMode="numeric" value={d.discount || ""} onChange={(e) => patchData({ discount: e.target.value })} placeholder="0" />
        <Input label="Tax / VAT (%)" inputMode="decimal" value={d.taxRate || ""} onChange={(e) => patchData({ taxRate: e.target.value })} placeholder="0" />
        <Input label="Amount Already Paid (TZS)" inputMode="numeric" value={d.amountPaid || ""} onChange={(e) => patchData({ amountPaid: e.target.value })} placeholder="0" />
      </div>

      <div className="rounded-xl border border-line bg-ink/60 p-4 text-sm space-y-1.5">
        <div className="flex justify-between text-dim"><span>Subtotal</span><span className="tabular-nums">TZS {formatTZS(totals.subtotal)}</span></div>
        {totals.discount > 0 ? <div className="flex justify-between text-dim"><span>Discount</span><span className="tabular-nums">- TZS {formatTZS(totals.discount)}</span></div> : null}
        {totals.taxRate > 0 ? <div className="flex justify-between text-dim"><span>Tax / VAT ({totals.taxRate}%)</span><span className="tabular-nums">TZS {formatTZS(totals.taxAmount)}</span></div> : null}
        <div className="flex justify-between font-semibold text-text pt-1.5 border-t border-line"><span>Total Amount</span><span className="tabular-nums">TZS {formatTZS(totals.grandTotal)}</span></div>
        {totals.amountPaid > 0 ? <div className="flex justify-between text-dim"><span>Less Amount Paid</span><span className="tabular-nums">- TZS {formatTZS(totals.amountPaid)}</span></div> : null}
        <div className="flex justify-between font-semibold text-accent text-base pt-1"><span>Balance Due</span><span className="tabular-nums">TZS {formatTZS(totals.balanceDue)}</span></div>
      </div>

      <Input label="Payment Instructions (Bank / Mobile Money)" type="textarea" value={d.paymentInstructions || ""} onChange={(e) => patchData({ paymentInstructions: e.target.value })} placeholder="Bank account, Tigo Pesa / M-Pesa payment details" />
      <Input label="Notes & Payment Terms" type="textarea" value={d.notes || ""} onChange={(e) => patchData({ notes: e.target.value })} placeholder="Payment due within 14 days of invoice date." />
      <Input label="Prepared / Authorized By" value={d.preparedBy || ""} onChange={(e) => patchData({ preparedBy: e.target.value })} />
      <SignaturePad label="Authorized Signature" value={d.signature} onChange={(sig) => patchData({ signature: sig })} />
    </div>
  );
};
