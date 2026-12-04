import { readFile } from "node:fs/promises";
import path from "node:path";
import ExcelJS from "exceljs";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, rgb } from "pdf-lib";

export type Cell = string | number | null;
export type Section = { name: string; columns: string[]; rows: Cell[][] };

export async function tableExcel(title: string, sections: Section[]): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const used = new Set<string>();
  for (const s of sections) {
    let name = s.name.replace(/[*?:\\/\[\]]/g, " ").slice(0, 28) || "Sheet"; while (used.has(name.toLowerCase())) name += "+";
    used.add(name.toLowerCase());
    const ws = wb.addWorksheet(name);
    ws.addRow([title]).font = { bold: true };
    const h = ws.addRow(s.columns); h.font = { bold: true, color: { argb: "FFFFFFFF" } };
    h.eachCell((c) => (c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF14213D" } }));
    s.rows.forEach((r) => (ws.addRow(r).alignment = { vertical: "top", wrapText: true }));
    s.columns.forEach((c, i) => (ws.getColumn(i + 1).width = Math.min(60, Math.max(12, c.length + 2, ...s.rows.slice(0, 200).map((r) => String(r[i] ?? "").length + 2)))));
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}

export async function tablePdf(title: string, sections: Section[]): Promise<Uint8Array> {
  const pdf = await PDFDocument.create(); pdf.registerFontkit(fontkit);
  const asset = (f: string) => readFile(path.join(process.cwd(), "assets", f));
  const font = await pdf.embedFont(await asset("DejaVuSans.ttf"), { subset: true }), bold = await pdf.embedFont(await asset("DejaVuSans-Bold.ttf"), { subset: true });
  const ok = new Set(font.getCharacterSet());
  const clean = (v: Cell) => [...String(v ?? "").replace(/\s+/g, " ")].map((c) => (ok.has(c.codePointAt(0)!) ? c : "?")).join("");
  const W = 842, H = 595, M = 34, ink = rgb(0.08, 0.13, 0.24);
  let page = pdf.addPage([W, H]), y = H - M;
  const wrap = (s: string, size: number, width: number) => {
    const out: string[] = []; let cur = "";
    for (const ch of s) { if (font.widthOfTextAtSize(cur + ch, size) > width && cur) { const cut = cur.lastIndexOf(" "); if (cut > cur.length / 2) { out.push(cur.slice(0, cut)); cur = cur.slice(cut + 1) + ch; } else { out.push(cur); cur = ch; } } else cur += ch; }
    return [...out, cur];
  };
  const line = (s: string, size: number, f = font) => { for (const l of wrap(clean(s), size, W - 2 * M - 20)) { if (y < M + size) { page = pdf.addPage([W, H]); y = H - M; } page.drawText(l, { x: M, y: y - size, size, font: f, color: ink }); y -= size * 1.6; } };
  line(title, 15, bold);
  for (const s of sections) {
    y -= 8; if (y < M + 60) { page = pdf.addPage([W, H]); y = H - M; } line(s.name, 11, bold);
    const weight = s.columns.map((c, i) => Math.min(40, Math.max(7, c.length, ...s.rows.slice(0, 100).map((r) => String(r[i] ?? "").length))));
    const total = weight.reduce((a, b) => a + b, 0), widths = weight.map((w) => (w / total) * (W - 2 * M));
    const row = (cells: Cell[], f: typeof font) => {
      const ls = cells.map((c, i) => wrap(clean(c), 7.5, widths[i] - 6)), h = Math.max(1, ...ls.map((l) => l.length)) * 10 + 5;
      if (y - h < M) { page = pdf.addPage([W, H]); y = H - M; if (f !== bold) row(s.columns, bold); }
      let x = M; ls.forEach((l, i) => { l.forEach((t, j) => page.drawText(t, { x: x + 3, y: y - 10 - j * 10, size: 7.5, font: f, color: ink })); x += widths[i]; });
      y -= h; page.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.4, color: rgb(0.85, 0.87, 0.9) });
    };
    row(s.columns, bold); if (!s.rows.length) line("No records.", 8); s.rows.forEach((r) => row(r, font));
  }
  return pdf.save();
}
