/** Deterministic spreadsheet tools (client-safe except parsing). */
import Decimal from "decimal.js";
export type Value = string | number | null;
export type Sheet = { name: string; rows: Value[][]; formulas?: { cell: string; formula: string; error?: string }[] };

export const colName = (i: number): string => (i >= 26 ? colName(Math.floor(i / 26) - 1) : "") + String.fromCharCode(65 + (i % 26));
const ERR = /^#(REF!|DIV\/0!|VALUE!|NAME\?|N\/A|NUM!|NULL!|SPILL!|CALC!)/;
export const FIXES: Record<string, string> = {
  "#REF!": "A referenced cell or sheet was deleted. Point the formula at the correct cell.", "#DIV/0!": "Divisor is zero or blank. Check the input, or use IF(divisor=0,\"\",…).",
  "#VALUE!": "Text is used where a number is needed. Check for spaces or units typed into number cells.", "#NAME?": "Misspelled function or missing quotes around text.",
  "#N/A": "A lookup found no match. Check spelling and spaces, or use IFERROR/XLOOKUP's not-found value.", "#NUM!": "Invalid numeric operation.", "#NULL!": "Wrong range separator.",
};
export const findErrors = (s: Sheet) => s.rows.flatMap((r, i) => r.map((v, j) => ({ cell: `${colName(j)}${i + 1}`, value: String(v ?? "") }))).filter((c) => ERR.test(c.value))
  .map((c) => ({ ...c, formula: s.formulas?.find((f) => f.cell === c.cell)?.formula ?? "", fix: FIXES[c.value.match(ERR)![0]] ?? "Check the formula." }));

export function clean(s: Sheet): { sheet: Sheet; report: string[] } {
  let trimmed = 0, numbers = 0;
  let rows = s.rows.map((r) => r.map((v) => {
    if (typeof v !== "string") return v;
    const t = v.replace(/\s+/g, " ").trim(); if (t !== v) trimmed++;
    // Only unambiguous numbers are converted; leading zeros are kept as text because they are often codes.
    if (/^-?(0|[1-9]\d{0,2}(,\d{3})+|[1-9]\d{0,11})(\.\d+)?$/.test(t) && t.replace(/[,.-]/g, "").length <= 15) { numbers++; return Number(t.replace(/,/g, "")); }
    return t || null;
  }));
  const before = rows.length;
  rows = rows.filter((r) => r.some((v) => v != null && v !== ""));
  const empty = before - rows.length, seen = new Set<string>();
  const unique = rows.filter((r, i) => { if (i === 0) return true; const k = JSON.stringify(r); if (seen.has(k)) return false; seen.add(k); return true; });
  return { sheet: { name: `${s.name} cleaned`.slice(0, 28), rows: unique }, report: [`${trimmed} cells had extra spaces`, `${numbers} text values converted to numbers`, `${empty} empty rows removed`, `${rows.length - unique.length} duplicate rows removed`] };
}

export type Agg = "sum" | "count" | "average" | "min" | "max";
export function pivot(s: Sheet, group: number, value: number, agg: Agg) {
  const m = new Map<string, Decimal[]>(); let skipped = 0;
  for (const r of s.rows.slice(1)) {
    const k = String(r[group] ?? "(blank)"), raw = r[value];
    if (!m.has(k)) m.set(k, []);
    if (agg === "count") { if (raw != null && raw !== "") m.get(k)!.push(new Decimal(1)); continue; }
    if (typeof raw === "number") m.get(k)!.push(new Decimal(raw)); else if (raw != null && raw !== "") skipped++;
  }
  const rows = [...m].map(([k, v]) => {
    const sum = v.reduce((a, b) => a.add(b), new Decimal(0));
    const out = !v.length ? (agg === "count" || agg === "sum" ? new Decimal(0) : null) : agg === "average" ? sum.div(v.length) : agg === "min" ? Decimal.min(...v) : agg === "max" ? Decimal.max(...v) : sum;
    return { key: k, value: out ? out.toDecimalPlaces(4).toNumber() : null };
  });
  return { rows, skipped };
}

/** Cell-by-cell comparison; rows are matched on the first column when its values are unique in both. */
export function compareSheets(a: Sheet, b: Sheet) {
  const unique = (s: Sheet) => new Set(s.rows.map((r) => String(r[0] ?? ""))).size === s.rows.length;
  const byKey = unique(a) && unique(b);
  const key = (r: Value[], i: number) => (byKey ? String(r[0] ?? "") : String(i + 1));
  const A = new Map(a.rows.map((r, i) => [key(r, i), r])), B = new Map(b.rows.map((r, i) => [key(r, i), r]));
  const out: { row: string; column: string; before: string; after: string; delta: string }[] = [];
  for (const k of new Set([...A.keys(), ...B.keys()])) {
    const x = A.get(k), y = B.get(k);
    if (!x || !y) { out.push({ row: k, column: "(whole row)", before: x ? x.join(" | ") : "", after: y ? y.join(" | ") : "", delta: "" }); continue; }
    for (let j = 0; j < Math.max(x.length, y.length); j++) {
      const p = x[j] ?? "", q = y[j] ?? "";
      if (String(p) === String(q)) continue;
      out.push({ row: k, column: String(a.rows[0]?.[j] ?? colName(j)), before: String(p), after: String(q), delta: typeof p === "number" && typeof q === "number" ? new Decimal(q).sub(p).toString() : "" });
    }
  }
  return { byKey, changes: out };
}
