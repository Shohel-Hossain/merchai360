import { readFile } from "node:fs/promises";
import path from "node:path";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { sourceRef, type ExportData } from "./data";

const W = 842, H = 595, M = 36;
const ink = rgb(0.08, 0.13, 0.24), line = rgb(0.87, 0.89, 0.92);

export async function toPdf(d: ExportData): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const asset = (f: string) => readFile(path.join(process.cwd(), "assets", f));
  const regular = await pdf.embedFont(await asset("DejaVuSans.ttf"), { subset: true });
  const bold = await pdf.embedFont(await asset("DejaVuSans-Bold.ttf"), { subset: true });
  const supported = new Set(regular.getCharacterSet());
  // The bundled font has no Bangla or CJK shaping; such characters are marked rather than silently dropped.
  let replaced = false;
  const clean = (s: string) => [...s.replace(/\s+/g, " ")].map((c) => (supported.has(c.codePointAt(0)!) ? c : ((replaced = true), "?"))).join("");

  let page: PDFPage = pdf.addPage([W, H]), y = H - M;
  const newPage = () => { page = pdf.addPage([W, H]); y = H - M; };
  const wrap = (s: string, f: PDFFont, size: number, width: number) => {
    const out: string[] = []; let cur = "";
    for (const word of clean(s).split(" ")) {
      const next = cur ? `${cur} ${word}` : word;
      if (f.widthOfTextAtSize(next, size) <= width) { cur = next; continue; }
      if (cur) out.push(cur);
      cur = word;
      while (f.widthOfTextAtSize(cur, size) > width) {
        let n = cur.length - 1;
        while (n > 1 && f.widthOfTextAtSize(cur.slice(0, n), size) > width) n--;
        out.push(cur.slice(0, n)); cur = cur.slice(n);
      }
    }
    return [...out, cur];
  };
  const text = (s: string, size = 9, f = regular) => {
    for (const l of wrap(s, f, size, W - 2 * M)) {
      if (y < M + size) newPage();
      page.drawText(l, { x: M, y: y - size, size, font: f, color: ink });
      y -= size * 1.5;
    }
  };
  const table = (title: string, cols: [string, number][], rows: string[][]) => {
    if (y < M + 80) newPage();
    y -= 10; text(title, 12, bold); y -= 2;
    const total = cols.reduce((a, c) => a + c[1], 0);
    const widths = cols.map((c) => (c[1] / total) * (W - 2 * M));
    const row = (cells: string[], f: PDFFont, header = false) => {
      const lines = cells.map((c, i) => wrap(c, f, 8, widths[i] - 8));
      const h = Math.max(...lines.map((l) => l.length)) * 11 + 6;
      if (y - h < M) { newPage(); if (!header) row(cols.map((c) => c[0]), bold, true); }
      if (header) page.drawRectangle({ x: M, y: y - h, width: W - 2 * M, height: h, color: rgb(0.95, 0.96, 0.98) });
      let x = M;
      lines.forEach((ls, i) => { ls.forEach((l, j) => page.drawText(l, { x: x + 4, y: y - 11 - j * 11, size: 8, font: f, color: ink })); x += widths[i]; });
      y -= h;
      page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.5, color: line });
    };
    row(cols.map((c) => c[0]), bold, true);
    if (!rows.length) text("None recorded.");
    rows.forEach((r) => row(r, regular));
  };

  const t = d.v.techPack;
  text(`Tech Pack Summary: ${t.styleNumber} (v${d.v.versionNo})`, 16, bold);
  text(`${t.buyerName} | ${t.title} | Source: ${d.v.fileName}`);
  text(d.banner, 9, bold); y -= 4; text(d.v.summary || "No summary.");
  table("Specifications", [["Specification", 3], ["Value", 5], ["Source", 3], ["Review", 1.3]],
    d.fields.map((f) => [`${f.label}${f.subject ? ` (${f.subject})` : ""}`, `${f.value} ${f.unit}`.trim(), sourceRef(f), f.status]));
  table("Measurements", [["Code", 1], ["Point of measure", 4], ["Size", 1], ["Value", 1.2], ["Tolerance", 1.6], ["Source", 3], ["Review", 1.3]],
    d.measurements.map((m) => [m.key, m.label, m.size, `${m.value} ${m.unit}`.trim(), m.tolPlus || m.tolMinus ? `+${m.tolPlus || "?"} / -${m.tolMinus || "?"}` : "Not stated", sourceRef(m), m.status]));
  table("Bill of materials", [["Item", 3], ["Description", 4], ["Cons./pc", 1.2], ["Wast.%", 1], ["Price", 1.4], ["Requirement", 1.5], ["Value", 1.4], ["Status", 1.3]],
    d.bom.map((l) => [l.item, l.description, l.consumption ? `${l.consumption} ${l.unit}` : "Required", l.wastagePct?.toString() ?? "Required",
      l.price ? `${l.price} ${l.currency}` : "Required", l.calc.requirement?.toString() ?? "-", l.calc.value ? `${l.calc.value.toFixed(2)} ${l.currency}` : "-", l.status]));
  text(`Order quantity: ${d.v.orderQty ?? "not entered"}. Material totals: ${d.totals.totals.map((x) => `${x.total.toFixed(2)} ${x.currency}`).join(", ") || "none"}. Incomplete lines: ${d.totals.incomplete}.`);
  table("Open issues", [["Type", 1.2], ["Severity", 1], ["Issue", 8]], d.v.issues.filter((i) => !i.resolved).map((i) => [i.type, i.severity, i.message]));
  table("Buyer clarification questions", [["No.", 0.6], ["Question", 7], ["Answer", 3]], d.v.questions.filter((q) => q.include).map((q, i) => [String(i + 1), q.question, q.answer]));
  if (replaced) { y -= 8; text("Some characters are shown as ? because the PDF font does not cover their script. The Excel export keeps the original text.", 8, bold); }
  const pages = pdf.getPages();
  pages.forEach((p, i) => p.drawText(`Page ${i + 1} of ${pages.length}`, { x: W - M - 60, y: 18, size: 7, font: regular, color: ink }));
  return pdf.save();
}
