// Financial configuration and accounting taxonomy for Methynix Software.
// Percentage revenue split buckets (50/10/40) were removed in v2.0 in favour
// of real expense accounting (OpEx vs. CapEx) for P&L, Financial Position,
// and Tax readiness.

// Default share of the agreed development price the client pays before work starts.
exports.DEPOSIT_RATE = 0.4;

// Official accounting expense categories.
exports.EXPENSE_CATEGORIES = [
  { key: "infrastructure", label: "Infrastructure & Servers", defaultType: "operating", taxDeductible: true },
  { key: "domain", label: "Domains & DNS", defaultType: "operating", taxDeductible: true },
  { key: "hosting", label: "Cloud Hosting & Databases", defaultType: "operating", taxDeductible: true },
  { key: "company_assets", label: "Company Assets & Equipment", defaultType: "capital", taxDeductible: true },
  { key: "maintenance", label: "Maintenance & Repairs", defaultType: "operating", taxDeductible: true },
  { key: "software_subscriptions", label: "Software, APIs & Subscriptions", defaultType: "operating", taxDeductible: true },
  { key: "marketing", label: "Marketing & Advertising", defaultType: "operating", taxDeductible: true },
  { key: "salaries_contractors", label: "Salaries & Contractors", defaultType: "operating", taxDeductible: true },
  { key: "office_utilities", label: "Office, Internet & Utilities", defaultType: "operating", taxDeductible: true },
  { key: "taxes_licenses", label: "Taxes, Licenses & Legal", defaultType: "operating", taxDeductible: true },
  { key: "transport_logistics", label: "Transport & Logistics", defaultType: "operating", taxDeductible: true },
  { key: "other", label: "Other Expenses", defaultType: "operating", taxDeductible: true },
];

exports.EXPENSE_CATEGORY_KEYS = exports.EXPENSE_CATEGORIES.map((c) => c.key);
exports.EXPENSE_TYPES = ["operating", "capital"];

exports.getCategoryMeta = (key) =>
  exports.EXPENSE_CATEGORIES.find((c) => c.key === key) || exports.EXPENSE_CATEGORIES[exports.EXPENSE_CATEGORIES.length - 1];
