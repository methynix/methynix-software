import { getBrand } from "../brands.js";
import { formatTZS, formatDate, toNumber, amountInWords } from "../format.js";
import { computeInvoiceTotals } from "../invoiceMath.js";

// Minimal zero-dependency Store-mode ZIP builder for valid OOXML (.docx) files.
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[i] = c >>> 0;
  }
  return t;
})();

const crc32 = (bytes) => {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
};

const u16 = (v) => [v & 0xff, (v >>> 8) & 0xff];
const u32 = (v) => [v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, (v >>> 24) & 0xff];

const buildZip = (files) => {
  const enc = new TextEncoder();
  const parts = [];
  const central = [];
  let offset = 0;

  for (const { name, content } of files) {
    const nameBytes = enc.encode(name);
    const dataBytes = typeof content === "string" ? enc.encode(content) : content;
    const crc = crc32(dataBytes);
    const size = dataBytes.length;

    const localHeader = new Uint8Array([
      0x50, 0x4b, 0x03, 0x04,
      20, 0, 0, 0, 0, 0, // version, flags, store method
      0, 0, 0, 0, // mod time/date
      ...u32(crc),
      ...u32(size),
      ...u32(size),
      ...u16(nameBytes.length),
      0, 0,
    ]);
    parts.push(localHeader, nameBytes, dataBytes);

    const centralHeader = new Uint8Array([
      0x50, 0x4b, 0x01, 0x02,
      20, 0, 20, 0, 0, 0, 0, 0,
      0, 0, 0, 0,
      ...u32(crc),
      ...u32(size),
      ...u32(size),
      ...u16(nameBytes.length),
      0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
      ...u32(offset),
    ]);
    central.push(centralHeader, nameBytes);
    offset += localHeader.length + nameBytes.length + dataBytes.length;
  }

  const centralSize = central.reduce((s, a) => s + a.length, 0);
  const eocd = new Uint8Array([
    0x50, 0x4b, 0x05, 0x06,
    0, 0, 0, 0,
    ...u16(files.length),
    ...u16(files.length),
    ...u32(centralSize),
    ...u32(offset),
    0, 0,
  ]);

  const totalLen = offset + centralSize + eocd.length;
  const out = new Uint8Array(totalLen);
  let pos = 0;
  for (const chunk of [...parts, ...central, eocd]) {
    out.set(chunk, pos);
    pos += chunk.length;
  }
  return out;
};

// -------------------- WordprocessingML Helpers --------------------
const esc = (v = "") =>
  String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");

const hexColor = (c = "#0e7f8f") => String(c).replace(/^#/, "").toUpperCase();

const run = (text, { bold = false, italic = false, size = 21, color = "1F2937" } = {}) => {
  const rPr = [
    bold ? "<w:b/>" : "",
    italic ? "<w:i/>" : "",
    `<w:color w:val="${hexColor(color)}"/>`,
    `<w:sz w:val="${size}"/>`,
    `<w:szCs w:val="${size}"/>`,
  ].join("");
  const lines = String(text ?? "").split(/\r?\n/);
  const content = lines
    .map((line, i) => `${i > 0 ? "<w:br/>" : ""}<w:t xml:space="preserve">${esc(line)}</w:t>`)
    .join("");
  return `<w:r><w:rPr>${rPr}</w:rPr>${content}</w:r>`;
};

const para = (runsXml, { align = "left", before = 0, after = 120, indent = 0, borderBottom = null } = {}) => {
  const jc = align !== "left" ? `<w:jc w:val="${align}"/>` : "";
  const ind = indent ? `<w:ind w:left="${indent}"/>` : "";
  const bdr = borderBottom
    ? `<w:pBdr><w:bottom w:val="single" w:sz="12" w:space="4" w:color="${hexColor(borderBottom)}"/></w:pBdr>`
    : "";
  return `<w:p><w:pPr>${jc}<w:spacing w:before="${before}" w:after="${after}" w:line="276" w:lineRule="auto"/>${ind}${bdr}</w:pPr>${runsXml}</w:p>`;
};

const heading = (text, color) =>
  para(run(text, { bold: true, size: 26, color }), { before: 220, after: 90, borderBottom: color });

const subheading = (text, color = "12303A") =>
  para(run(text, { bold: true, size: 22, color }), { before: 150, after: 60 });

const bodyP = (text, opts = {}) => para(run(text, { size: 21, ...opts }), { after: 110 });

const bulletP = (text) => para(run(`•  ${text}`, { size: 21 }), { after: 70, indent: 360 });

const tableXml = (headers, rows, primaryHex = "12303A") => {
  const colCount = Math.max(headers.length, 1);
  const colW = Math.floor(9360 / colCount);
  const cell = (text, { header = false, bold = false, bg = null } = {}) => {
    const shd = bg ? `<w:shd w:val="clear" w:color="auto" w:fill="${hexColor(bg)}"/>` : "";
    return `<w:tc><w:tcPr><w:tcW w:w="${colW}" w:type="dxa"/>${shd}<w:tcMar><w:top w:w="90" w:type="dxa"/><w:bottom w:w="90" w:type="dxa"/><w:left w:w="120" w:type="dxa"/><w:right w:w="120" w:type="dxa"/></w:tcMar></w:tcPr>${para(
      run(text, { bold: header || bold, size: header ? 19 : 19, color: header ? "FFFFFF" : "1F2937" }),
      { after: 0 }
    )}</w:tc>`;
  };

  const headRow = `<w:tr>${headers.map((h) => cell(h, { header: true, bg: primaryHex })).join("")}</w:tr>`;
  const bodyRows = rows
    .map((r, idx) => `<w:tr>${r.map((c) => cell(c ?? "—", { bg: idx % 2 === 1 ? "F8FAFC" : null })).join("")}</w:tr>`)
    .join("");

  return `<w:tbl><w:tblPr><w:tblW w:w="9360" w:type="dxa"/><w:tblBorders>
    <w:top w:val="single" w:sz="6" w:space="0" w:color="CBD5E1"/>
    <w:left w:val="single" w:sz="6" w:space="0" w:color="CBD5E1"/>
    <w:bottom w:val="single" w:sz="6" w:space="0" w:color="CBD5E1"/>
    <w:right w:val="single" w:sz="6" w:space="0" w:color="CBD5E1"/>
    <w:insideH w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>
    <w:insideV w:val="single" w:sz="4" w:space="0" w:color="CBD5E1"/>
  </w:tblBorders></w:tblPr>${headRow}${bodyRows}</w:tbl>${para("", { after: 100 })}`;
};

const letterhead = (brand, docTitle, refNumber, dateStr) => {
  const primary = brand.colors?.primary || "#0e7f8f";
  const dark = brand.colors?.dark || "#12303a";
  return [
    para(run(brand.name, { bold: true, size: 34, color: dark }), { align: "center", after: 40 }),
    para(run(`${brand.legalName} — "${brand.tagline}"`, { italic: true, size: 20, color: primary }), { align: "center", after: 40 }),
    para(
      run([brand.registration ? `Reg. No. ${brand.registration}` : null, brand.address, brand.website, brand.email, brand.phone].filter(Boolean).join(" • "), {
        size: 17,
        color: "6B7280",
      }),
      { align: "center", after: 140, borderBottom: primary }
    ),
    para(run(docTitle.toUpperCase(), { bold: true, size: 30, color: primary }), { align: "center", before: 140, after: 60 }),
    para(run(`Reference: ${refNumber || "DRAFT"}   |   Date: ${formatDate(dateStr)}`, { bold: true, size: 19, color: "374151" }), {
      align: "center",
      after: 180,
    }),
  ].join("");
};

// -------------------- Document Type Builders --------------------
const buildProposalBody = (doc, brand) => {
  const d = doc.data || {};
  const primary = brand.colors?.primary || "#0e7f8f";
  const dark = brand.colors?.dark || "#12303a";
  const devRows = (d.devCosts || []).filter((r) => r.component || r.cost);
  const devTotal = devRows.reduce((s, r) => s + toNumber(r.cost), 0);

  return [
    letterhead(brand, `Project Proposal — ${d.projectTitle || doc.title || "Software System"}`, d.reference || doc.number, d.date),
    tableXml(
      ["Prepared For (Client)", "Prepared By"],
      [[`${doc.client?.name || "—"}\n${[doc.client?.address, doc.client?.email, doc.client?.phone].filter(Boolean).join(" • ")}`, `${d.preparedBy || brand.preparer}\n${brand.legalName}`]],
      dark
    ),
    heading("1. System Overview", primary),
    bodyP(d.overview || "System overview as agreed with the client."),
    heading("2. System Modules", primary),
    tableXml(["Module", "Description"], (d.modules || []).filter((m) => m.module).map((m) => [m.module, m.description || "—"]), dark),
    heading("3. Key Features", primary),
    ...(d.features || []).filter(Boolean).map((f) => bulletP(f)),
    heading("4. Third-Party Services & Infrastructure", primary),
    tableXml(["Service", "Purpose", "Provider"], (d.services || []).filter((s) => s.service).map((s) => [s.service, s.purpose, s.provider]), dark),
    heading("5. Development Costs (TZS)", primary),
    tableXml(
      ["Component", "Cost (TZS)", "Notes"],
      [...devRows.map((r) => [r.component, formatTZS(toNumber(r.cost)), r.note || "—"]), ["TOTAL DEVELOPMENT COST", `TZS ${formatTZS(devTotal)}`, `${d.depositPercent || 40}% deposit to start`]],
      dark
    ),
    heading("6. Recurring / Operational Costs", primary),
    tableXml(["Item", "Estimated Cost"], (d.recurring || []).filter((r) => r.item).map((r) => [r.item, r.cost || "Variable"]), dark),
    heading("7. Estimated Project Timeline", primary),
    tableXml(["Phase", "Duration", "Days"], (d.timeline || []).filter((t) => t.phase).map((t) => [t.phase, t.duration || "—", t.days || "—"]), dark),
    heading("8. Terms & Conditions", primary),
    ...(d.terms || []).filter(Boolean).map((t) => bulletP(t)),
    d.conclusion ? `${heading("9. Conclusion", primary)}${bodyP(d.conclusion)}` : "",
    para(run(`Prepared by: ${d.preparedBy || brand.preparer} (${brand.legalName})`, { bold: true, size: 20 }), { before: 240 }),
  ].join("");
};

const buildContractBody = (doc, brand) => {
  const d = doc.data || {};
  const primary = brand.colors?.primary || "#0e7f8f";
  const total = toNumber(d.totalFee) || toNumber(doc.total);
  const depositPct = toNumber(d.depositPercent) || 40;
  const deposit = Math.round((total * depositPct) / 100);
  const balance = total - deposit;
  const clientName = doc.client?.name || "________________";
  const modules = (d.systemModules || []).filter(Boolean);
  const phases = (d.phases || []).filter(Boolean);

  return [
    letterhead(brand, `Software Development Agreement — ${d.projectTitle || doc.title || ""}`, d.reference || doc.number, d.date),
    bodyP(`This Software Development Agreement ("Agreement") is entered into on ${formatDate(d.date)} by and between:`),
    bodyP(`(1) ${brand.legalName.toUpperCase()}, ${brand.entity}, represented by ${d.representative || brand.preparer} ("Developer"); AND`),
    bodyP(`(2) ${clientName.toUpperCase()}${doc.client?.address ? `, of ${doc.client.address}` : ""} ("Client").`),
    heading("1. Definitions", primary),
    bodyP(`1.1 "System" means ${d.projectTitle || "the software system"} described in Proposal Ref. ${d.proposalRef || "________"}${modules.length ? `, including: ${modules.join(", ")}` : ""}.`),
    bodyP(`1.2 "Deliverables" means all software, source code, documentation, and assets produced under this Agreement.`),
    heading("2. Scope of Work & Change Requests", primary),
    bodyP("2.1 The Developer shall design, develop, test, and deliver the System substantially in accordance with the agreed Proposal."),
    d.scopePrinciple ? bodyP(`2.2 Functional Principle: ${d.scopePrinciple}`) : "",
    bodyP(
      `${d.scopePrinciple ? "2.3" : "2.2"} Any change to the scope described in the Proposal must be agreed in writing by both Parties. Up to three (3) minor adjustments within the agreed scope may be accommodated; however, where more than three (3) additional features or functional enhancements are added into the System, such additions shall be treated as out-of-scope work requiring additional money to be paid by the Client (at a fee agreed in writing prior to implementation) and a corresponding extension of the delivery timeline.`
    ),
    heading("3. Project Timeline", primary),
    bodyP(`3.1 Estimated duration: ${d.durationText || "as set out in the Proposal"}${phases.length ? `. Phases: ${phases.join("; ")}` : ""}.`),
    bodyP("3.2 Delays caused by Client feedback, content, or access credentials extend the timeline accordingly."),
    heading("4. Fees and Payment Terms", primary),
    bodyP(`4.1 Total one-time development fee: TZS ${formatTZS(total)} (${amountInWords(total)}).`),
    bodyP(`4.2 Payment schedule: (a) ${depositPct}% upfront non-refundable deposit of TZS ${formatTZS(deposit)} upon signing; (b) remaining ${100 - depositPct}% balance of TZS ${formatTZS(balance)} upon final delivery and acceptance.`),
    bodyP(`4.3 Recurring/operational costs (hosting, domains, storage, third-party fees) are separate${d.recurringEstimate ? `, estimated at ${d.recurringEstimate}` : ""}, and payable directly to providers.`),
    heading("5. Ownership & Intellectual Property", primary),
    bodyP("5.1 Full source code and Deliverables transfer to the Client only upon receipt of final payment in full. Until then, all IP remains the sole property of the Developer."),
    heading("6. Warranty & Maintenance", primary),
    bodyP(`6.1 The Developer provides ${d.warrantyMonths || 3} months of free bug-fix warranty after go-live. Ongoing maintenance beyond warranty is optional under a separate yearly agreement.`),
    heading("7. Confidentiality, Termination & Governing Law", primary),
    bodyP(`7.1 Both Parties shall keep proprietary information strictly confidential. Material breach uncured after ${d.cureDays || 14} days written notice permits termination with pro-rata payment for work completed.`),
    bodyP(`7.2 Governed by the laws of the United Republic of Tanzania. Unresolved disputes after ${d.disputeDays || 30} days negotiation may proceed to mediation or Tanzanian courts.`),
    heading("8. Signatures", primary),
    tableXml(
      [`For ${brand.legalName}`, "For the Client"],
      [[`Name: ${d.representative || brand.preparer}\n\nSignature: ______________________\n\nDate: ${formatDate(d.providerSignDate)}`, `Name: ${clientName}\n\nSignature: ______________________\n\nDate: ______________________`]],
      brand.colors?.dark || "#12303a"
    ),
  ].join("");
};

const buildInvoiceBody = (doc, brand) => {
  const d = doc.data || {};
  const primary = brand.colors?.primary || "#0e7f8f";
  const dark = brand.colors?.dark || "#12303a";
  const items = Array.isArray(d.items) ? d.items : [];
  const totals = computeInvoiceTotals({ ...d, items });
  const words = d.amountInWords || amountInWords(totals.balanceDue || totals.grandTotal);

  return [
    letterhead(brand, `Invoice${d.projectTitle ? ` — ${d.projectTitle}` : ""}`, d.reference || doc.number, d.date),
    tableXml(
      ["Bill To", "Invoice Details"],
      [[
        `${doc.client?.name || "—"}\n${[doc.client?.address, doc.client?.email, doc.client?.phone].filter(Boolean).join("\n")}`,
        `Invoice No: ${d.reference || doc.number}\nIssue Date: ${formatDate(d.date)}\nDue Date: ${formatDate(d.dueDate)}\nStatus: ${String(doc.status || "draft").toUpperCase()}`,
      ]],
      dark
    ),
    heading("Itemized Charges (TZS)", primary),
    tableXml(
      ["#", "Description", "Qty", "Unit Price (TZS)", "Amount (TZS)"],
      items.map((it, idx) => {
        const qty = Math.max(toNumber(it.quantity), 0);
        const rate = Math.max(toNumber(it.unitPrice), 0);
        return [String(idx + 1), it.description || "—", String(qty), formatTZS(rate), formatTZS(qty * rate)];
      }),
      dark
    ),
    tableXml(
      ["Summary", "Amount (TZS)"],
      [
        ["Subtotal", formatTZS(totals.subtotal)],
        ...(totals.discount > 0 ? [["Discount", `- ${formatTZS(totals.discount)}`]] : []),
        ...(totals.taxRate > 0 ? [[`Tax / VAT (${totals.taxRate}%)`, formatTZS(totals.taxAmount)]] : []),
        ["Total Invoice Amount", formatTZS(totals.grandTotal)],
        ...(totals.amountPaid > 0 ? [["Less Amount Paid", `- ${formatTZS(totals.amountPaid)}`]] : []),
        ["BALANCE DUE", `TZS ${formatTZS(totals.balanceDue)}`],
      ],
      primary
    ),
    bodyP(`Amount in words: ${words}`, { bold: true }),
    d.paymentInstructions ? `${subheading("Payment Instructions", primary)}${bodyP(d.paymentInstructions)}` : "",
    d.notes ? `${subheading("Notes & Terms", primary)}${bodyP(d.notes)}` : "",
    para(run(`Authorized by: ${d.preparedBy || brand.preparer} (${brand.legalName})`, { bold: true, size: 20 }), { before: 220 }),
  ].join("");
};

const buildReceiptBody = (doc, brand) => {
  const d = doc.data || {};
  const primary = brand.colors?.primary || "#0e7f8f";
  const dark = brand.colors?.dark || "#12303a";
  const total = toNumber(d.totalAmount);
  const paid = toNumber(d.amountPaid);
  const balance = d.balanceDue !== undefined && d.balanceDue !== "" ? toNumber(d.balanceDue) : Math.max(total - paid, 0);
  const words = d.amountInWords || amountInWords(paid || total);

  return [
    letterhead(brand, "Payment Receipt", doc.number, d.date),
    tableXml(
      ["Field", "Details"],
      [
        ["Received With Thanks From", doc.client?.name || d.receivedFrom || "—"],
        ["The Sum Of (In Words)", words],
        ["Being Payment For", d.paymentFor || "—"],
        ["Payment Method", d.method === "other" && d.methodOther ? d.methodOther : d.method || "—"],
        ["Total Amount", `TZS ${formatTZS(total)}`],
        ["Amount Paid", `TZS ${formatTZS(paid)}`],
        ["Balance Due", `TZS ${formatTZS(balance)}`],
      ],
      dark
    ),
    para(run(`Received by: ${d.receivedByName || brand.operator}   |   ${brand.legalName}`, { bold: true, size: 20 }), { before: 240 }),
    para(run("Thank you for your business!", { bold: true, color: primary, size: 22 }), { align: "center", before: 240 }),
  ].join("");
};

const buildTechnicalBody = (doc, brand) => {
  const d = doc.data || {};
  const primary = brand.colors?.primary || "#0e7f8f";
  const dark = brand.colors?.dark || "#12303a";
  const parts = [
    letterhead(brand, `Technical Specification — ${d.projectTitle || doc.title || ""}`, d.reference || doc.number, d.date),
    bodyP(`Version: ${d.version || "1.0"}   |   Status: ${d.docStatus || "Draft"}   |   Prepared by: ${d.preparedBy || brand.preparer}`),
  ];

  (d.sections || []).forEach((sec, idx) => {
    parts.push(heading(`${idx + 1}. ${sec.title || "Section"}`, primary));
    (sec.blocks || []).forEach((b) => {
      if (b.type === "heading" && b.text) parts.push(subheading(b.text, dark));
      else if (b.type === "paragraph" && b.text) parts.push(bodyP(b.text));
      else if (b.type === "bullets") (b.items || []).filter(Boolean).forEach((it) => parts.push(bulletP(it)));
      else if (b.type === "numbered") (b.items || []).filter(Boolean).forEach((it, i) => parts.push(bodyP(`${i + 1}. ${it}`)));
      else if (b.type === "table" && b.columns?.length) parts.push(tableXml(b.columns, b.rows || [], dark));
    });
  });

  return parts.join("");
};

// -------------------- Public API --------------------
export const docxFilename = (doc) => {
  const label = { proposal: "Proposal", contract: "Agreement", technical: "Technical_Document", receipt: "Receipt", invoice: "Invoice" }[doc.type] || doc.type;
  const title = (doc.data?.projectTitle || doc.client?.name || "").replace(/[^\w]+/g, "_").replace(/^_|_$/g, "");
  return `${[title, doc.data?.reference || doc.number, label].filter(Boolean).join("_")}.docx`;
};

export const toDocxBlob = (doc) => {
  const brand = getBrand(doc.data?.brand);
  let bodyXml = "";
  if (doc.type === "proposal") bodyXml = buildProposalBody(doc, brand);
  else if (doc.type === "contract") bodyXml = buildContractBody(doc, brand);
  else if (doc.type === "invoice") bodyXml = buildInvoiceBody(doc, brand);
  else if (doc.type === "technical") bodyXml = buildTechnicalBody(doc, brand);
  else bodyXml = buildReceiptBody(doc, brand);

  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${bodyXml}
    <w:sectPr>
      <w:pgSz w:w="11906" w:h="16838"/>
      <w:pgMar w:top="1080" w:right="1080" w:bottom="1080" w:left="1080" w:header="720" w:footer="720" w:gutter="0"/>
    </w:sectPr>
  </w:body>
</w:document>`;

  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`;

  const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

  const zipBytes = buildZip([
    { name: "[Content_Types].xml", content: contentTypes },
    { name: "_rels/.rels", content: rels },
    { name: "word/document.xml", content: documentXml },
  ]);

  return new Blob([zipBytes], {
    type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  });
};

export const toDocxBase64 = (doc) => {
  const blob = toDocxBlob(doc);
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("Could not encode Word document."));
    reader.readAsDataURL(blob);
  });
};

export const downloadDocx = (doc, filename) => {
  const blob = toDocxBlob(doc);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename || docxFilename(doc);
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
