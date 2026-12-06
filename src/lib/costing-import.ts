/** Reads a costing spreadsheet into costing lines. Pure. Nothing is guessed: a row with a problem is reported, not repaired. */
import { blankFabric, type CostData } from "./costing";

export const COST_COLUMNS = ["Section", "Name", "Consumption or amount", "Per", "Unit", "Wastage %", "Price", "Currency"] as const;
const SECTIONS: Record<string, "fabrics" | "trims" | "cm" | "embellishment" | "commercial"> = { fabric: "fabrics", trim: "trims", trims: "trims", cm: "cm", embellishment: "embellishment", commercial: "commercial" };
const NUM = /^\d{1,12}(\.\d{1,8})?$/;

export function parseCostRows(rows: unknown[][], currency: string): { lines: Pick<CostData, "fabrics" | "trims" | "cm" | "embellishment" | "commercial">; errors: string[]; count: number } {
  const lines = { fabrics: [], trims: [], cm: [], embellishment: [], commercial: [] } as ReturnType<typeof parseCostRows>["lines"], errors: string[] = [];
  const t = (v: unknown) => (v == null ? "" : String(v).trim());
  const start = /^section$/i.test(t(rows[0]?.[0])) ? 1 : 0;
  rows.slice(start).forEach((r, i) => {
    if (!r.some((c) => t(c))) return;
    const at = `Row ${i + start + 1}`, sec = SECTIONS[t(r[0]).toLowerCase()], name = t(r[1]), qty = t(r[2]), per = /^piece|pc|pcs$/i.test(t(r[3])) ? "PIECE" : "DOZEN", cur = (t(r[7]) || currency).toUpperCase();
    if (!sec) return void errors.push(`${at}: Section must be Fabric, Trim, CM, Embellishment or Commercial.`);
    if (!name) return void errors.push(`${at}: Name is missing.`);
    if (qty && !NUM.test(qty)) return void errors.push(`${at}: "${qty}" is not a valid number.`);
    if (t(r[5]) && !NUM.test(t(r[5]))) return void errors.push(`${at}: Wastage "${t(r[5])}" is not a valid number.`);
    if (t(r[6]) && !NUM.test(t(r[6]))) return void errors.push(`${at}: Price "${t(r[6])}" is not a valid number.`);
    if (sec === "fabrics") lines.fabrics.push({ ...blankFabric(), name, consumption: qty, basis: per, unit: t(r[4]) || "kg", wastagePct: t(r[5]), price: t(r[6]), currency: cur });
    else if (sec === "trims") lines.trims.push({ name, consumption: qty, basis: per, unit: t(r[4]) || "pcs", wastagePct: t(r[5]), price: t(r[6]), currency: cur });
    else if (sec === "commercial") lines.commercial.push({ name, type: "AMOUNT", value: qty, basis: per, currency: cur });
    else lines[sec].push({ name, amount: qty, basis: per, currency: cur });
  });
  return { lines, errors, count: Object.values(lines).reduce((n, l) => n + l.length, 0) };
}
