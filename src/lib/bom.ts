import { D, type Dec } from "./units";

export type BomCalcInput = { consumption: Dec | null; wastagePct: Dec | null; price: Dec | null; unit: string; currency: string };

/**
 * requirement = consumption per garment x order quantity x (1 + wastage% / 100)
 * value       = requirement x price per unit
 * A missing input leaves the result empty; nothing is assumed (blank wastage is not zero).
 */
export function calcBom(line: BomCalcInput, orderQty: number | null) {
  const missing: string[] = [];
  if (orderQty == null) missing.push("order quantity");
  if (line.consumption == null) missing.push("consumption");
  if (!line.unit.trim()) missing.push("unit");
  if (line.wastagePct == null) missing.push("wastage %");
  if (missing.length) return { requirement: null, value: null, missing: [...missing, ...priceMissing(line)], formula: "" };
  const requirement = line.consumption!.mul(orderQty!).mul(new D(1).add(line.wastagePct!.div(100))).toDecimalPlaces(4, D.ROUND_HALF_UP);
  const pm = priceMissing(line);
  const value = pm.length ? null : requirement.mul(line.price!).toDecimalPlaces(2, D.ROUND_HALF_UP);
  let formula = `${line.consumption} × ${orderQty} × (1 + ${line.wastagePct}%) = ${requirement} ${line.unit}`;
  if (value) formula += `; × ${line.price} ${line.currency} = ${value.toFixed(2)} ${line.currency}`;
  return { requirement, value, missing: pm, formula };
}
const priceMissing = (l: BomCalcInput) => [...(l.price == null ? ["price"] : []), ...(!l.currency.trim() ? ["currency"] : [])];

/** Totals are kept per currency; different currencies are never added together. */
export function totalsByCurrency(lines: (BomCalcInput & { status: string })[], orderQty: number | null) {
  const totals = new Map<string, Dec>();
  let incomplete = 0;
  for (const l of lines) {
    if (l.status === "REJECTED") continue;
    const r = calcBom(l, orderQty);
    if (!r.value) { incomplete++; continue; }
    const c = l.currency.trim().toUpperCase();
    totals.set(c, (totals.get(c) ?? new D(0)).add(r.value));
  }
  return { totals: [...totals].map(([currency, total]) => ({ currency, total })), incomplete };
}

export function parseAmount(s: string, label: string): Dec | null {
  const t = s.trim();
  if (!t) return null;
  if (!/^\d{1,9}(\.\d{1,6})?$/.test(t)) throw new Error(`${label} must be a non-negative number, for example 0.285`);
  return new D(t);
}
