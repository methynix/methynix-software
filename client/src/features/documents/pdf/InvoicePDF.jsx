import { Document, Page, View, Text, Image } from "@react-pdf/renderer";
import { getBrand } from "../brands";
import { formatTZS, formatDate, toNumber, amountInWords } from "../format";
import { COLORS, base, Letterhead, Footer } from "./parts";
import { DEFAULT_SIGNATURE } from "./assets";
import { computeInvoiceTotals } from "../invoiceMath";

export const InvoicePDF = ({ doc, assets = {} }) => {
  const d = doc.data || {};
  const brand = getBrand(d.brand);
  const primary = brand.colors?.primary || COLORS.tealDeep;
  const dark = brand.colors?.dark || COLORS.navy;
  const tint = brand.colors?.tint || COLORS.lightBg;

  const items = Array.isArray(d.items) && d.items.length ? d.items : [];
  const totals = computeInvoiceTotals({ ...d, items });
  const refNumber = d.reference || doc.number || "DRAFT";
  const words = d.amountInWords || amountInWords(totals.balanceDue || totals.grandTotal);

  return (
    <Document title={`Invoice ${refNumber}`}>
      <Page size="A4" style={base.page}>
        <Letterhead brand={brand} logo={assets.logo} />
        <View style={[base.rule, { backgroundColor: primary }]} />

        {/* Header Banner */}
        <View style={{ flexDirection: "row", marginBottom: 16 }}>
          <View style={{ flex: 1.25, backgroundColor: dark, justifyContent: "center", paddingVertical: 12, paddingHorizontal: 16 }}>
            <Text style={{ color: COLORS.white, fontFamily: "Helvetica-Bold", fontSize: 19, letterSpacing: 1 }}>INVOICE</Text>
            {d.projectTitle ? (
              <Text style={{ color: "#cbd5e1", fontSize: 9, marginTop: 3 }}>{d.projectTitle}</Text>
            ) : null}
          </View>
          <View style={{ flex: 1, backgroundColor: tint, justifyContent: "center", paddingVertical: 10, paddingHorizontal: 14 }}>
            <Text style={{ fontSize: 9 }}><Text style={base.bold}>Invoice No: </Text>{refNumber}</Text>
            <Text style={{ fontSize: 9, marginTop: 2 }}><Text style={base.bold}>Issue Date: </Text>{formatDate(d.date)}</Text>
            {d.dueDate ? <Text style={{ fontSize: 9, marginTop: 2 }}><Text style={base.bold}>Due Date: </Text>{formatDate(d.dueDate)}</Text> : null}
            <Text style={{ fontSize: 9, marginTop: 2 }}><Text style={base.bold}>Status: </Text>{String(doc.status || "draft").toUpperCase()}</Text>
          </View>
        </View>

        {/* Bill To / From */}
        <View style={{ flexDirection: "row", justifyContent: "space-between", marginBottom: 16 }}>
          <View style={{ width: "48%" }}>
            <Text style={[base.bold, { fontSize: 8.5, color: primary, marginBottom: 4 }]}>BILL TO</Text>
            <Text style={[base.bold, { fontSize: 10.5 }]}>{doc.client?.name || "—"}</Text>
            {doc.client?.address ? <Text style={[base.small, base.muted]}>{doc.client.address}</Text> : null}
            {doc.client?.email ? <Text style={[base.small, base.muted]}>{doc.client.email}</Text> : null}
            {doc.client?.phone ? <Text style={[base.small, base.muted]}>{doc.client.phone}</Text> : null}
          </View>
          <View style={{ width: "48%" }}>
            <Text style={[base.bold, { fontSize: 8.5, color: primary, marginBottom: 4 }]}>FROM</Text>
            <Text style={[base.bold, { fontSize: 10.5 }]}>{brand.legalName}</Text>
            <Text style={[base.small, base.muted]}>{brand.address}</Text>
            <Text style={[base.small, base.muted]}>{brand.email} • {brand.phone}</Text>
          </View>
        </View>

        {/* Line Items Table */}
        <View style={{ borderWidth: 1, borderColor: COLORS.border, borderRadius: 3 }}>
          <View style={{ flexDirection: "row", backgroundColor: dark, paddingVertical: 7, paddingHorizontal: 8 }}>
            <Text style={[base.bold, { width: 26, color: COLORS.white, fontSize: 8.5 }]}>#</Text>
            <Text style={[base.bold, { flex: 1, color: COLORS.white, fontSize: 8.5 }]}>DESCRIPTION</Text>
            <Text style={[base.bold, { width: 42, color: COLORS.white, fontSize: 8.5, textAlign: "right" }]}>QTY</Text>
            <Text style={[base.bold, { width: 92, color: COLORS.white, fontSize: 8.5, textAlign: "right" }]}>UNIT PRICE (TZS)</Text>
            <Text style={[base.bold, { width: 96, color: COLORS.white, fontSize: 8.5, textAlign: "right" }]}>AMOUNT (TZS)</Text>
          </View>
          {items.map((item, idx) => {
            const qty = Math.max(toNumber(item.quantity), 0);
            const rate = Math.max(toNumber(item.unitPrice), 0);
            const line = qty * rate;
            return (
              <View
                key={idx}
                style={{
                  flexDirection: "row",
                  paddingVertical: 7,
                  paddingHorizontal: 8,
                  borderTopWidth: 1,
                  borderTopColor: COLORS.border,
                  backgroundColor: idx % 2 === 1 ? COLORS.rowAlt : COLORS.white,
                }}
              >
                <Text style={{ width: 26, fontSize: 9, color: COLORS.muted }}>{idx + 1}</Text>
                <Text style={{ flex: 1, fontSize: 9 }}>{item.description || "—"}</Text>
                <Text style={{ width: 42, fontSize: 9, textAlign: "right" }}>{qty}</Text>
                <Text style={{ width: 92, fontSize: 9, textAlign: "right" }}>{formatTZS(rate)}</Text>
                <Text style={[base.bold, { width: 96, fontSize: 9, textAlign: "right" }]}>{formatTZS(line)}</Text>
              </View>
            );
          })}
        </View>

        {/* Totals Box */}
        <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 14 }}>
          <View style={{ width: "48%", paddingRight: 10 }}>
            <Text style={[base.bold, { fontSize: 8.5, color: primary, marginBottom: 3 }]}>AMOUNT IN WORDS</Text>
            <Text style={[base.small, { color: COLORS.ink }]}>{words}</Text>
            {d.paymentInstructions ? (
              <View style={{ marginTop: 10, padding: 8, backgroundColor: tint, borderLeftWidth: 2.5, borderLeftColor: primary }}>
                <Text style={[base.bold, { fontSize: 8.5, color: dark, marginBottom: 2 }]}>PAYMENT INSTRUCTIONS</Text>
                <Text style={[base.small, { fontSize: 8.3 }]}>{d.paymentInstructions}</Text>
              </View>
            ) : null}
          </View>

          <View style={{ width: "48%", borderWidth: 1, borderColor: primary, borderRadius: 3 }}>
            <View style={{ flexDirection: "row", padding: 6.5, borderBottomWidth: 1, borderBottomColor: COLORS.border }}>
              <Text style={{ flex: 1, fontSize: 9 }}>Subtotal</Text>
              <Text style={{ width: 105, fontSize: 9, textAlign: "right" }}>TZS {formatTZS(totals.subtotal)}</Text>
            </View>
            {totals.discount > 0 ? (
              <View style={{ flexDirection: "row", padding: 6.5, borderBottomWidth: 1, borderBottomColor: COLORS.border }}>
                <Text style={{ flex: 1, fontSize: 9 }}>Discount</Text>
                <Text style={{ width: 105, fontSize: 9, textAlign: "right" }}>- TZS {formatTZS(totals.discount)}</Text>
              </View>
            ) : null}
            {totals.taxRate > 0 ? (
              <View style={{ flexDirection: "row", padding: 6.5, borderBottomWidth: 1, borderBottomColor: COLORS.border }}>
                <Text style={{ flex: 1, fontSize: 9 }}>Tax / VAT ({totals.taxRate}%)</Text>
                <Text style={{ width: 105, fontSize: 9, textAlign: "right" }}>TZS {formatTZS(totals.taxAmount)}</Text>
              </View>
            ) : null}
            <View style={{ flexDirection: "row", padding: 7, backgroundColor: COLORS.rowAlt, borderBottomWidth: 1, borderBottomColor: COLORS.border }}>
              <Text style={[base.bold, { flex: 1, fontSize: 9.5 }]}>Total Invoice</Text>
              <Text style={[base.bold, { width: 105, fontSize: 9.5, textAlign: "right" }]}>TZS {formatTZS(totals.grandTotal)}</Text>
            </View>
            {totals.amountPaid > 0 ? (
              <View style={{ flexDirection: "row", padding: 6.5, borderBottomWidth: 1, borderBottomColor: COLORS.border }}>
                <Text style={{ flex: 1, fontSize: 9 }}>Less Amount Paid</Text>
                <Text style={{ width: 105, fontSize: 9, textAlign: "right" }}>- TZS {formatTZS(totals.amountPaid)}</Text>
              </View>
            ) : null}
            <View style={{ flexDirection: "row", padding: 8, backgroundColor: dark }}>
              <Text style={[base.bold, { flex: 1, fontSize: 10, color: COLORS.white }]}>BALANCE DUE</Text>
              <Text style={[base.bold, { width: 115, fontSize: 10, color: COLORS.white, textAlign: "right" }]}>TZS {formatTZS(totals.balanceDue)}</Text>
            </View>
          </View>
        </View>

        {d.notes ? (
          <View style={{ marginTop: 14 }}>
            <Text style={[base.bold, { fontSize: 8.5, color: primary, marginBottom: 2 }]}>NOTES &amp; TERMS</Text>
            <Text style={[base.small, base.muted]}>{d.notes}</Text>
          </View>
        ) : null}

        {/* Signature */}
        <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 28 }}>
          <View style={{ width: 210 }}>
            {(d.signature || assets.signature || DEFAULT_SIGNATURE) ? (
              <Image src={d.signature || assets.signature || DEFAULT_SIGNATURE} style={{ height: 38, objectFit: "contain", marginBottom: 2 }} />
            ) : <View style={{ height: 38 }} />}
            <View style={{ borderTopWidth: 1, borderTopColor: COLORS.muted, paddingTop: 4 }}>
              <Text style={base.small}>{d.preparedBy || brand.preparer}</Text>
              <Text style={[base.small, base.muted]}>{brand.preparerTitle}, {brand.legalName}</Text>
            </View>
          </View>
          <View style={{ width: 170, justifyContent: "flex-end" }}>
            <View style={{ borderTopWidth: 1, borderTopColor: COLORS.muted, paddingTop: 4, marginTop: 38 }}>
              <Text style={[base.small, base.muted]}>Official Stamp</Text>
            </View>
          </View>
        </View>

        <Footer>{`${brand.legalName} • ${brand.website} • ${brand.email}`}</Footer>
      </Page>
    </Document>
  );
};
