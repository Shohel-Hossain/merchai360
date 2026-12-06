/** Solid colour, solid size packing worked out from the order breakdown. Pure. */
import Decimal from "decimal.js";
import type { Breakdown } from "./order";

export type Carton = { perCarton: number; lengthCm: string; widthCm: string; heightCm: string; netKg: string; grossKg: string };
export type PackLine = { color: string; size: string; qty: number; cartons: number; from: number; to: number; loose: number };

export function readCarton(q: Record<string, string | undefined>): Carton {
  const num = (k: string, label: string, required: boolean) => {
    const v = (q[k] ?? "").trim();
    if (!v && !required) return "";
    if (!/^\d{1,4}(\.\d{1,3})?$/.test(v) || Number(v) <= 0) throw new Error(`${label} must be a number above 0.`);
    return v;
  };
  const per = Number(q.perCarton);
  if (!Number.isInteger(per) || per < 1 || per > 5000) throw new Error("Pieces per carton must be a whole number from 1 to 5000.");
  return { perCarton: per, lengthCm: num("length", "Carton length", true), widthCm: num("width", "Carton width", true), heightCm: num("height", "Carton height", true), netKg: num("net", "Net weight", false), grossKg: num("gross", "Gross weight", false) };
}

export function pack(breakdown: Breakdown, c: Carton) {
  let next = 1;
  const lines: PackLine[] = [];
  for (const color of breakdown) for (const s of color.sizes) {
    if (!s.qty) continue;
    const cartons = Math.ceil(s.qty / c.perCarton);
    lines.push({ color: color.color, size: s.size, qty: s.qty, cartons, from: next, to: next + cartons - 1, loose: s.qty % c.perCarton });
    next += cartons;
  }
  const cartons = next - 1, pieces = lines.reduce((a, l) => a + l.qty, 0);
  const cbm = new Decimal(c.lengthCm).mul(c.widthCm).mul(c.heightCm).div(1_000_000).mul(cartons).toDecimalPlaces(3).toString();
  const weight = (kg: string) => (kg ? new Decimal(kg).mul(cartons).toDecimalPlaces(2).toString() : null);
  return { lines, cartons, pieces, cbm, netKg: weight(c.netKg), grossKg: weight(c.grossKg), partCartons: lines.filter((l) => l.loose).length };
}
