import { toNumber } from "./format.js";

export const computeInvoiceTotals = (d = {}) => {
  const items = Array.isArray(d.items) ? d.items : [];
  const subtotal = items.reduce((sum, item) => {
    const qty = Math.max(toNumber(item.quantity), 0);
    const rate = Math.max(toNumber(item.unitPrice), 0);
    return sum + qty * rate;
  }, 0);
  const discount = Math.max(toNumber(d.discount), 0);
  const taxable = Math.max(subtotal - discount, 0);
  const taxRate = Math.max(toNumber(d.taxRate), 0);
  const taxAmount = Math.round(taxable * (taxRate / 100));
  const grandTotal = taxable + taxAmount;
  const amountPaid = Math.max(toNumber(d.amountPaid), 0);
  const balanceDue = Math.max(grandTotal - amountPaid, 0);
  return { subtotal, discount, taxRate, taxAmount, grandTotal, amountPaid, balanceDue };
};
