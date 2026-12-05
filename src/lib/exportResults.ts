import jsPDF from "jspdf";
import { fmtC, type SolveResult } from "@/lib/cubicSolvers";

export type ExportPayload = {
  coeffs: { A: number; B: number; C: number; D: number };
  presetLabel?: string | null;
  results: SolveResult[];
};

const DOI_URL = "https://doi.org/10.1063/5.0073851";
const DOI_REF =
  "Fernández Molina, R. A.; Sigalotti, L. Di G.; Rendón, O.; Mejias, A. J. (2022). " +
  "A rapidly convergent method for solving third-order polynomials. " +
  "AIP Advances 12, 045002. DOI: 10.1063/5.0073851";

const polynomialString = (A: number, B: number, C: number, D: number) => {
  const term = (coef: number, suffix: string, first: boolean) => {
    if (coef === 0) return "";
    const sign = coef < 0 ? " - " : first ? "" : " + ";
    const abs = Math.abs(coef);
    const num = abs === 1 && suffix !== "" ? "" : `${abs}`;
    return `${sign}${num}${suffix}`;
  };
  let out = "";
  out += term(A, "x^3", true);
  out += term(B, "x^2", out === "");
  out += term(C, "x", out === "");
  out += term(D, "", out === "");
  return `${out || "0"} = 0`;
};

const iterationsLabel = (method: string) =>
  method.toLowerCase().includes("newton") ? "iterations" : "terms";

export const buildTextReport = (payload: ExportPayload): string => {
  const { coeffs, presetLabel, results } = payload;
  const now = new Date();
  const lines: string[] = [];
  lines.push("Cubic Solver Lab — Results export");
  lines.push("=".repeat(60));
  lines.push(`Generated: ${now.toISOString()} (${now.toLocaleString()})`);
  if (presetLabel) lines.push(`Preset: ${presetLabel}`);
  lines.push("");
  lines.push("Polynomial coefficients (Ax^3 + Bx^2 + Cx + D = 0)");
  lines.push("-".repeat(60));
  lines.push(`A = ${coeffs.A}`);
  lines.push(`B = ${coeffs.B}`);
  lines.push(`C = ${coeffs.C}`);
  lines.push(`D = ${coeffs.D}`);
  lines.push(`Equation: ${polynomialString(coeffs.A, coeffs.B, coeffs.C, coeffs.D)}`);
  lines.push("");

  for (const r of results) {
    lines.push(`Method: ${r.method}`);
    lines.push("-".repeat(60));
    lines.push(`${iterationsLabel(r.method)}: ${r.iterations}`);
    r.roots.forEach((rt, i) => {
      lines.push(`  x${i + 1} = ${fmtC(rt)}`);
    });
    if (r.notes) lines.push(`Notes: ${r.notes}`);
    lines.push("");
  }

  lines.push("Reference");
  lines.push("-".repeat(60));
  lines.push(DOI_REF);
  lines.push(DOI_URL);
  lines.push("");
  lines.push(
    "This export was produced by an independent educational implementation. " +
      "The peer-reviewed paper remains the authoritative reference."
  );
  return lines.join("\n");
};

const triggerDownload = (blob: Blob, filename: string) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

const filenameStamp = () => {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(
    d.getMinutes()
  )}${pad(d.getSeconds())}`;
};

export const exportAsTxt = (payload: ExportPayload) => {
  const text = buildTextReport(payload);
  const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
  triggerDownload(blob, `cubic-solver-results-${filenameStamp()}.txt`);
};

export const exportAsPdf = (payload: ExportPayload) => {
  const { coeffs, presetLabel, results } = payload;
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 48;
  let y = margin;

  const ensureSpace = (needed: number) => {
    if (y + needed > pageH - margin) {
      doc.addPage();
      y = margin;
    }
  };

  const writeLine = (text: string, opts?: { size?: number; bold?: boolean; color?: [number, number, number] }) => {
    const size = opts?.size ?? 10;
    doc.setFont("helvetica", opts?.bold ? "bold" : "normal");
    doc.setFontSize(size);
    if (opts?.color) doc.setTextColor(...opts.color);
    else doc.setTextColor(20, 20, 20);
    const wrapped = doc.splitTextToSize(text, pageW - margin * 2);
    for (const ln of wrapped) {
      ensureSpace(size + 4);
      doc.text(ln, margin, y);
      y += size + 4;
    }
  };

  const divider = () => {
    ensureSpace(12);
    doc.setDrawColor(200);
    doc.line(margin, y, pageW - margin, y);
    y += 10;
  };

  // Header
  writeLine("Cubic Solver Lab — Results export", { size: 16, bold: true });
  const now = new Date();
  writeLine(`Generated: ${now.toLocaleString()}`, { size: 9, color: [110, 110, 110] });
  if (presetLabel) writeLine(`Preset: ${presetLabel}`, { size: 9, color: [110, 110, 110] });
  divider();

  // Coefficients
  writeLine("Polynomial coefficients", { size: 12, bold: true });
  writeLine(`A = ${coeffs.A}`);
  writeLine(`B = ${coeffs.B}`);
  writeLine(`C = ${coeffs.C}`);
  writeLine(`D = ${coeffs.D}`);
  writeLine(`Equation: ${polynomialString(coeffs.A, coeffs.B, coeffs.C, coeffs.D)}`, { bold: true });
  divider();

  // Methods
  for (const r of results) {
    writeLine(r.method, { size: 12, bold: true });
    writeLine(`${iterationsLabel(r.method)}: ${r.iterations}`, { size: 9, color: [110, 110, 110] });
    r.roots.forEach((rt, i) => {
      writeLine(`  x${i + 1} = ${fmtC(rt)}`);
    });
    if (r.notes) writeLine(`Notes: ${r.notes}`, { size: 9, color: [110, 110, 110] });
    y += 6;
  }

  divider();
  writeLine("Reference", { size: 12, bold: true });
  writeLine(DOI_REF, { size: 9 });
  doc.setTextColor(40, 90, 200);
  ensureSpace(14);
  doc.textWithLink(DOI_URL, margin, y, { url: DOI_URL });
  y += 14;
  writeLine(
    "This export was produced by an independent educational implementation. The peer-reviewed paper remains the authoritative reference.",
    { size: 8, color: [120, 120, 120] }
  );

  doc.save(`cubic-solver-results-${filenameStamp()}.pdf`);
};
