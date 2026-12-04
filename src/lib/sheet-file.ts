import ExcelJS from "exceljs";
import type { Sheet, Value } from "./sheets";
const MAX_ROWS = 5000, MAX_COLS = 60;

function parseCsv(text: string): Value[][] {
  const rows: string[][] = [[]]; let cur = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"' && !cur) q = true;
    else if (c === ",") { rows[rows.length - 1].push(cur); cur = ""; }
    else if (c === "\n") { rows[rows.length - 1].push(cur.replace(/\r$/, "")); cur = ""; rows.push([]); }
    else cur += c;
  }
  rows[rows.length - 1].push(cur);
  if (rows[rows.length - 1].length === 1 && !rows[rows.length - 1][0]) rows.pop();
  return rows;
}

export async function readSheets(name: string, data: Uint8Array): Promise<Sheet[]> {
  const limit = (n: number, c: number) => { if (n > MAX_ROWS || c > MAX_COLS) throw new Error(`Sheets are limited to ${MAX_ROWS} rows and ${MAX_COLS} columns.`); };
  if (name.toLowerCase().endsWith(".csv")) { const rows = parseCsv(new TextDecoder().decode(data).replace(/^﻿/, "")); limit(rows.length, Math.max(0, ...rows.map((r) => r.length))); return [{ name: "CSV", rows }]; }
  if (!name.toLowerCase().endsWith(".xlsx") || data[0] !== 0x50 || data[1] !== 0x4b) throw new Error("Upload an .xlsx or .csv file.");
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(Buffer.from(data) as unknown as ExcelJS.Buffer);
  const out: Sheet[] = [];
  wb.eachSheet((ws) => {
    limit(ws.rowCount, ws.columnCount);
    const rows: Value[][] = [], formulas: NonNullable<Sheet["formulas"]> = [];
    for (let i = 1; i <= ws.rowCount; i++) {
      const row: Value[] = [];
      for (let j = 1; j <= ws.columnCount; j++) {
        const c = ws.getCell(i, j); let v: unknown = c.value;
        if (v && typeof v === "object" && !(v instanceof Date)) {
          const o = v as { formula?: string; sharedFormula?: string; result?: unknown; error?: string };
          if (o.formula || o.sharedFormula) { formulas.push({ cell: c.address, formula: o.formula ?? c.formula }); v = o.result; if (v && typeof v === "object" && "error" in v) v = (v as { error: string }).error; }
          else v = o.error ?? c.text;
        }
        row.push(v == null ? null : v instanceof Date ? v.toISOString().slice(0, 10) : typeof v === "number" ? v : String(v));
      }
      rows.push(row);
    }
    out.push({ name: ws.name, rows, formulas });
  });
  if (!out.length) throw new Error("The file has no sheets.");
  return out;
}
