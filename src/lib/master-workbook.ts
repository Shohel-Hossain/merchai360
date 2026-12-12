import ExcelJS from "exceljs";
import { control, isOpen, type Input } from "./control";
import { pretty } from "./resources";

const NAVY = "FF0E1433", ACCENT = "FF5B45F5", PALE = "FFEEF0FB";
const num = (v: { toString(): string } | null | undefined) => (v == null ? null : Number(v.toString()));
const head = (ws: ExcelJS.Worksheet, row = 1) => {
  const r = ws.getRow(row);
  r.font = { bold: true, color: { argb: "FFFFFFFF" } };
  r.fill = { type: "pattern", pattern: "solid", fgColor: { argb: NAVY } };
  r.alignment = { vertical: "middle", wrapText: true };
  r.height = 22;
};
const dateCols = (ws: ExcelJS.Worksheet, cols: number[]) => cols.forEach((c) => { ws.getColumn(c).numFmt = "dd-mmm-yy"; });
const sheet = (wb: ExcelJS.Workbook, name: string, cols: [string, number][], rows: unknown[][]) => {
  const ws = wb.addWorksheet(name, { views: [{ state: "frozen", ySplit: 1 }] });
  ws.addRow(cols.map((c) => c[0]));
  cols.forEach((c, i) => { ws.getColumn(i + 1).width = c[1]; });
  head(ws);
  rows.forEach((r) => ws.addRow(r));
  if (rows.length) ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: cols.length } };
  return ws;
};

/**
 * One workbook from order receipt to shipment. The Dashboard sheet is built from formulas that read the
 * Orders sheet, so edits made in Excel update the dashboard. Nothing here changes a record in the app.
 */
export async function masterWorkbook(input: Input, now: Date, company: string) {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Merchandising AI 360";
  wb.calcProperties.fullCalcOnLoad = true;
  const dash = wb.addWorksheet("Dashboard", { views: [{ showGridLines: false }] });
  const state = control(input, now);
  const health = new Map(state.orders.map((h) => [h.order.id, h]));
  const orderNo = new Map(input.orders.map((o) => [o.id, o.internalNo]));
  const ref = (id: string | null) => (id ? orderNo.get(id) ?? "" : "");

  const O = sheet(wb, "Orders", [["Order no", 14], ["Buyer", 20], ["Buyer PO", 16], ["Style no", 16], ["Quantity", 11], ["Unit price", 11], ["Currency", 9], ["Value", 14], ["Shipment date", 13], ["Shipped date", 13], ["Status", 14], ["Days left", 10], ["Late?", 9], ["Health", 10], ["TNA done %", 11], ["Material in %", 12], ["Sewn %", 9], ["Next step", 30], ["Why flagged", 44]],
    [...input.orders].sort((a, b) => +a.shipmentDate - +b.shipmentDate).map((o, i) => {
      const h = health.get(o.id), r = i + 2;
      return [o.internalNo, o.buyer.name, o.buyerPo, o.styleNo, o.quantity, num(o.unitPrice), o.currency,
        { formula: `E${r}*F${r}`, result: o.quantity * (num(o.unitPrice) ?? 0) }, o.shipmentDate, o.shippedDate ?? null, o.status,
        { formula: `IF(OR(K${r}="NEW",K${r}="CONFIRMED",K${r}="IN_PRODUCTION"),I${r}-TODAY(),"")` },
        { formula: `IF(AND(OR(K${r}="NEW",K${r}="CONFIRMED",K${r}="IN_PRODUCTION"),I${r}<TODAY()),"LATE","")` },
        h?.light ?? "", h?.tnaPct == null ? "" : h.tnaPct / 100, h?.materialPct == null ? "" : h.materialPct / 100, h?.sewnPct == null ? "" : h.sewnPct / 100, h?.next ?? "", h?.reasons.join("; ") ?? ""];
    }));
  dateCols(O, [9, 10]);
  [8].forEach((c) => { O.getColumn(c).numFmt = "#,##0"; });
  [15, 16, 17].forEach((c) => { O.getColumn(c).numFmt = "0%"; });
  const last = Math.max(O.rowCount, 2), rng = (col: string) => `Orders!$${col}$2:$${col}$${Math.max(last, 500)}`;
  if (last > 1) {
    for (let r = 2; r <= last; r++) O.getCell(`K${r}`).dataValidation = { type: "list", allowBlank: false, formulae: ['"NEW,CONFIRMED,IN_PRODUCTION,SHIPPED,CLOSED,CANCELLED"'] };
    O.addConditionalFormatting({ ref: `N2:N${last}`, rules: [
      { type: "cellIs", operator: "equal", formulae: ['"RED"'], priority: 1, style: { fill: { type: "pattern", pattern: "solid", bgColor: { argb: "FFFECACA" } }, font: { color: { argb: "FF991B1B" }, bold: true } } },
      { type: "cellIs", operator: "equal", formulae: ['"AMBER"'], priority: 2, style: { fill: { type: "pattern", pattern: "solid", bgColor: { argb: "FFFEF3C7" } }, font: { color: { argb: "FF92400E" }, bold: true } } },
      { type: "cellIs", operator: "equal", formulae: ['"GREEN"'], priority: 3, style: { fill: { type: "pattern", pattern: "solid", bgColor: { argb: "FFD1FAE5" } }, font: { color: { argb: "FF065F46" }, bold: true } } }] });
    O.addConditionalFormatting({ ref: `M2:M${last}`, rules: [{ type: "cellIs", operator: "equal", formulae: ['"LATE"'], priority: 4, style: { font: { color: { argb: "FFDC2626" }, bold: true } } }] });
  }

  sheet(wb, "TNA", [["Order no", 14], ["Step no", 8], ["Step", 30], ["Planned", 12], ["Actual", 12], ["Status", 12], ["Days late", 10], ["Notes", 36]],
    input.orders.flatMap((o) => [...o.tna].sort((a, b) => a.seq - b.seq).map((t) => [o.internalNo, t.seq, t.name, t.planned, t.actual, t.status, null, t.notes ?? ""])))
    .eachRow((row, n) => { if (n > 1) row.getCell(7).value = { formula: `IF(F${n}="DONE",IF(E${n}="","",MAX(0,E${n}-D${n})),MAX(0,TODAY()-D${n}))` }; });
  dateCols(wb.getWorksheet("TNA")!, [4, 5]);

  sheet(wb, "Samples", [["Order no", 14], ["Style no", 16], ["Type", 14], ["Status", 14], ["Revision", 9], ["Required", 12], ["Submitted", 12], ["Decision", 12]],
    input.samples.map((s) => [ref(s.orderId), s.styleNo, pretty(s.type), s.status, s.revision, s.requiredDate, s.submittedDate, s.decisionDate ?? null]));
  dateCols(wb.getWorksheet("Samples")!, [6, 7, 8]);

  const M = sheet(wb, "Materials", [["Order no", 14], ["Item", 28], ["Type", 12], ["Status", 14], ["Required qty", 13], ["Received qty", 13], ["Unit", 8], ["Received %", 11], ["Expected", 12]],
    input.bookings.map((b) => [ref(b.orderId), b.item, pretty(b.materialType), b.status, num(b.requiredQty), num(b.receivedQty), b.unit, null, b.expectedDate]));
  M.eachRow((row, n) => { if (n > 1) row.getCell(8).value = { formula: `IF(E${n}>0,F${n}/E${n},"")` }; });
  M.getColumn(8).numFmt = "0%"; dateCols(M, [9]);

  sheet(wb, "Production", [["Order no", 14], ["Date", 12], ["Cut", 10], ["Sewn", 10], ["Finished", 10], ["Packed", 10], ["Rejected", 10]],
    (input.production ?? []).map((p) => [ref(p.orderId), p.date, p.cut, p.sewn, p.finished, p.packed, p.rejected]));
  dateCols(wb.getWorksheet("Production")!, [2]);

  sheet(wb, "Inspections", [["Order no", 14], ["Date", 12], ["Stage", 16], ["Result", 10]],
    (input.inspections ?? []).map((i) => [ref(i.orderId), i.date, pretty(i.stage), i.result]));
  dateCols(wb.getWorksheet("Inspections")!, [2]);

  sheet(wb, "Shipment and LC", [["LC no", 16], ["Order no", 14], ["Currency", 9], ["Amount", 14], ["Latest shipment", 14], ["Expiry", 12], ["Status", 12], ["Days to latest shipment", 14]],
    (input.lcs ?? []).map((l) => [l.lcNo, ref(l.orderId), l.currency, num(l.amount), l.latestShipment, l.expiryDate, l.status, null]))
    .eachRow((row, n) => { if (n > 1) row.getCell(8).value = { formula: `E${n}-TODAY()` }; });
  dateCols(wb.getWorksheet("Shipment and LC")!, [5, 6]);

  // Dashboard
  dash.columns = [{ width: 3 }, { width: 26 }, { width: 16 }, { width: 3 }, { width: 26 }, { width: 16 }, { width: 3 }, { width: 26 }, { width: 16 }];
  dash.mergeCells("B1:I1"); dash.getCell("B1").value = `${company} order to shipment dashboard`;
  dash.getCell("B1").font = { size: 20, bold: true, color: { argb: "FFFFFFFF" } };
  dash.getCell("B1").fill = { type: "pattern", pattern: "solid", fgColor: { argb: NAVY } };
  dash.getRow(1).height = 38; dash.getCell("B1").alignment = { vertical: "middle" };
  dash.mergeCells("B2:I2"); dash.getCell("B2").value = { formula: `"Updated "&TEXT(TODAY(),"dd mmm yyyy")&". Edit the Orders sheet and these numbers follow."` };
  dash.getCell("B2").font = { italic: true, color: { argb: "FF64748B" } };
  const open = `(COUNTIF(${rng("K")},"NEW")+COUNTIF(${rng("K")},"CONFIRMED")+COUNTIF(${rng("K")},"IN_PRODUCTION"))`;
  const openQty = ["NEW", "CONFIRMED", "IN_PRODUCTION"].map((s) => `SUMIF(${rng("K")},"${s}",${rng("E")})`).join("+");
  const dueIn = (n: number) => ["NEW", "CONFIRMED", "IN_PRODUCTION"].map((s) => `COUNTIFS(${rng("K")},"${s}",${rng("I")},">="&TODAY(),${rng("I")},"<="&TODAY()+${n})`).join("+");
  const kpis: [string, string, string][] = [
    ["Orders in the book", `COUNTA(${rng("A")})`, "0"], ["Running orders", open, "0"], ["Pieces running", openQty, "#,##0"],
    ["Late (past ship date)", `COUNTIF(${rng("M")},"LATE")`, "0"], ["Ship in 7 days", dueIn(7), "0"], ["Ship in 30 days", dueIn(30), "0"],
    ["Red orders", `COUNTIF(${rng("N")},"RED")`, "0"], ["Amber orders", `COUNTIF(${rng("N")},"AMBER")`, "0"],
    ["Shipped on time %", `IFERROR(SUMPRODUCT((${rng("K")}="SHIPPED")+(${rng("K")}="CLOSED"),--(${rng("J")}<>""),--(${rng("J")}<=${rng("I")}))/SUMPRODUCT((${rng("K")}="SHIPPED")+(${rng("K")}="CLOSED"),--(${rng("J")}<>"")),"-")`, "0%"]];
  kpis.forEach(([label, f, fmt], i) => {
    const row = 4 + Math.floor(i / 3) * 3, col = 2 + (i % 3) * 3;
    const l = dash.getCell(row, col), v = dash.getCell(row + 1, col);
    dash.mergeCells(row, col, row, col + 1); dash.mergeCells(row + 1, col, row + 1, col + 1);
    l.value = label; l.font = { size: 10, color: { argb: "FF64748B" }, bold: true };
    v.value = { formula: f }; v.numFmt = fmt; v.font = { size: 24, bold: true, color: { argb: label.startsWith("Late") || label.startsWith("Red") ? "FFDC2626" : ACCENT } }; v.alignment = { horizontal: "left" };
    for (const c of [l, v]) c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: PALE } };
    dash.getRow(row + 1).height = 34;
  });

  let r = 14;
  dash.mergeCells(r, 2, r, 3); dash.getCell(r, 2).value = "Order pipeline"; dash.getCell(r, 2).font = { bold: true, size: 13 };
  r++; const pipeStart = r;
  for (const s of ["NEW", "CONFIRMED", "IN_PRODUCTION", "SHIPPED", "CLOSED", "CANCELLED"]) {
    dash.getCell(r, 2).value = pretty(s);
    dash.getCell(r, 3).value = { formula: `COUNTIF(${rng("K")},"${s}")` };
    dash.getCell(r, 5).value = { formula: `SUMIF(${rng("K")},"${s}",${rng("E")})` }; dash.getCell(r, 5).numFmt = "#,##0\" pcs\"";
    r++;
  }
  dash.getCell(pipeStart - 1, 5).value = "Pieces"; dash.getCell(pipeStart - 1, 5).font = { bold: true, size: 13 };
  dash.addConditionalFormatting({ ref: `C${pipeStart}:C${r - 1}`, rules: [{ type: "dataBar", priority: 5, cfvo: [{ type: "num", value: 0 }, { type: "max" }], color: { argb: "FF8B7CF6" } } as never] });

  r += 1;
  dash.mergeCells(r, 2, r, 3); dash.getCell(r, 2).value = "By buyer (running orders)"; dash.getCell(r, 2).font = { bold: true, size: 13 };
  dash.getCell(r, 5).value = "Pieces"; dash.getCell(r, 6).value = "Red"; for (const c of [5, 6]) dash.getCell(r, c).font = { bold: true, size: 13 };
  r++; const buyers = [...new Set(input.orders.map((o) => o.buyer.name))].sort().slice(0, 25), bStart = r;
  for (const b of buyers) {
    const esc = b.replace(/"/g, '""');
    dash.getCell(r, 2).value = b;
    dash.getCell(r, 3).value = { formula: ["NEW", "CONFIRMED", "IN_PRODUCTION"].map((s) => `COUNTIFS(${rng("B")},$B${r},${rng("K")},"${s}")`).join("+") };
    dash.getCell(r, 5).value = { formula: ["NEW", "CONFIRMED", "IN_PRODUCTION"].map((s) => `SUMIFS(${rng("E")},${rng("B")},$B${r},${rng("K")},"${s}")`).join("+") }; dash.getCell(r, 5).numFmt = "#,##0";
    dash.getCell(r, 6).value = { formula: `COUNTIFS(${rng("B")},$B${r},${rng("N")},"RED")` };
    void esc; r++;
  }
  if (buyers.length) dash.addConditionalFormatting({ ref: `C${bStart}:C${r - 1}`, rules: [{ type: "dataBar", priority: 6, cfvo: [{ type: "num", value: 0 }, { type: "max" }], color: { argb: "FF8B7CF6" } } as never] });
  r += 1;
  dash.mergeCells(r, 2, r, 9);
  dash.getCell(r, 2).value = "Health colours and next steps come from the app at the time of download. Status, dates and quantities you change here only change this file, not the app.";
  dash.getCell(r, 2).font = { italic: true, size: 9, color: { argb: "FF64748B" } }; dash.getCell(r, 2).alignment = { wrapText: true };
  dash.getRow(r).height = 28;
  void isOpen;
  return Buffer.from(await wb.xlsx.writeBuffer());
}
