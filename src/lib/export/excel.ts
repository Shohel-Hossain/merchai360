import ExcelJS from "exceljs";
import { OTHER_COSTS, sourceRef, type ExportData } from "./data";

export async function toExcel(d: ExportData): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const sheet = (name: string, headers: string[], widths: number[], rows: (string | number | null)[][]) => {
    const ws = wb.addWorksheet(name);
    ws.addRow([d.banner]).font = { bold: true, color: { argb: "FFB45309" } };
    const h = ws.addRow(headers);
    h.font = { bold: true, color: { argb: "FFFFFFFF" } };
    h.eachCell((c) => (c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF14213D" } }));
    rows.forEach((r) => (ws.addRow(r).alignment = { vertical: "top", wrapText: true }));
    widths.forEach((w, i) => (ws.getColumn(i + 1).width = w));
    ws.views = [{ state: "frozen", ySplit: 2 }];
    return ws;
  };
  const t = d.v.techPack;
  sheet("Summary", ["Field", "Value"], [24, 100], [
    ["Buyer", t.buyerName], ["Style number", t.styleNumber], ["Title", t.title], ["Version", d.v.versionNo],
    ["Source file", d.v.fileName], ["Status", d.v.status], ["Extraction model", d.v.model ?? ""], ["Summary", d.v.summary],
  ]);
  sheet("Specifications", ["Section", "Applies to", "Specification", "Value", "Unit", "Source", "Quoted text", "Review"], [24, 18, 24, 40, 8, 24, 40, 12],
    d.fields.map((f) => [f.section, f.subject, f.label, f.value, f.unit, sourceRef(f), f.quote, f.status]));
  sheet("Measurements", ["Code", "Point of measure", "Size", "Value", "Unit", "Tol +", "Tol -", "Source", "Review"], [10, 32, 8, 10, 8, 8, 8, 28, 12],
    d.measurements.map((m) => [m.key, m.label, m.size, m.value, m.unit, m.tolPlus, m.tolMinus, sourceRef(m), m.status]));
  const num = (x: { toNumber(): number } | null) => (x ? x.toNumber() : null);
  sheet("BOM", ["Category", "Item", "Description", "Placement", "Color", "Supplier", "Consumption / pc", "Unit", "Wastage %", "Price / unit", "Currency", "Status", "Revision"],
    [12, 26, 36, 18, 14, 18, 16, 8, 11, 12, 9, 11, 9],
    d.bom.map((l) => [l.category, l.item, l.description, l.placement, l.color, l.supplier, num(l.consumption), l.unit, num(l.wastagePct), num(l.price), l.currency, l.status, l.revision]));

  // Costing input sheet with live formulas: fill the blank yellow cells and the totals calculate.
  const ws = wb.addWorksheet("Costing Input");
  ws.addRow([d.banner]).font = { bold: true };
  ws.addRow(["Order quantity", d.v.orderQty]);
  ws.addRow([]);
  ws.addRow(["Item", "Category", "Consumption / pc", "Unit", "Wastage %", "Total requirement", "Price / unit", "Currency", "Value"]).font = { bold: true };
  const input = (c: ExcelJS.Cell) => (c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFEF3C7" } });
  input(ws.getCell("B2"));
  d.bom.forEach((l) => {
    const r = ws.addRow([l.item, l.category, num(l.consumption), l.unit, num(l.wastagePct), null, num(l.price), l.currency, null]);
    const n = r.number;
    r.getCell(6).value = { formula: `IF(COUNT($B$2,C${n},E${n})<3,"",ROUND(C${n}*$B$2*(1+E${n}/100),4))`, result: l.calc.requirement?.toNumber() ?? "" };
    r.getCell(9).value = { formula: `IF(COUNT(F${n},G${n})<2,"",ROUND(F${n}*G${n},2))`, result: l.calc.value?.toNumber() ?? "" };
    [3, 4, 5, 7, 8].forEach((c) => input(r.getCell(c)));
  });
  ws.addRow([]);
  ws.addRow(["Material totals are per currency and include only complete lines."]);
  d.totals.totals.forEach((x) => ws.addRow([`Material total ${x.currency}`, x.total.toNumber()]));
  ws.addRow([`Incomplete lines: ${d.totals.incomplete}`]);
  ws.addRow([]);
  ws.addRow(["Other cost inputs", "Amount per piece", "Currency", "Basis / note"]).font = { bold: true };
  OTHER_COSTS.forEach((c) => { const r = ws.addRow([c]); [2, 3, 4].forEach((i) => input(r.getCell(i))); });
  [56, 18, 18, 10, 11, 18, 12, 10, 14].forEach((w, i) => (ws.getColumn(i + 1).width = w));

  sheet("Issues", ["Type", "Severity", "Issue", "Location", "Found by", "Resolved", "Resolution"], [12, 10, 80, 24, 10, 10, 30],
    d.v.issues.map((i) => [i.type, i.severity, i.message, i.location, i.source, i.resolved ? "Yes" : "No", i.resolution]));
  sheet("Buyer Questions", ["No.", "Question", "Reason", "Buyer answer"], [6, 80, 40, 40],
    d.v.questions.filter((q) => q.include).map((q, i) => [i + 1, q.question, q.reason, q.answer]));
  return Buffer.from(await wb.xlsx.writeBuffer());
}
