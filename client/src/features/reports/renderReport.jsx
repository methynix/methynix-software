import { pdf } from "@react-pdf/renderer";
import { ReportPDF } from "./ReportPDF";

export const buildReportBlob = async (report, sections) =>
  pdf(<ReportPDF report={report} sections={sections} />).toBlob();

export const reportFilename = (report) => {
  const safeLabel = String(report.period.label || "Report").replace(/[^\w]+/g, "_").replace(/^_|_$/g, "");
  return `Methynix_Report_${safeLabel}.pdf`;
};

export const blobToBase64 = (blob) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("Could not encode report PDF."));
    reader.readAsDataURL(blob);
  });

export const downloadReportPdf = async (report, sections) => {
  const blob = await buildReportBlob(report, sections);
  const filename = reportFilename(report);
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return { blob, filename };
};

export const previewReportPdf = async (report, sections) => {
  const win = window.open("", "_blank");
  try {
    const blob = await buildReportBlob(report, sections);
    const url = URL.createObjectURL(blob);
    if (win) win.location.href = url;
    else window.open(url, "_blank", "noopener");
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch (err) {
    if (win) win.close();
    throw err;
  }
};
