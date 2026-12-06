/** Deterministic garment costing. Pure and client-safe: the editor and the server run the same code. All results are per garment piece. */
import Decimal from "decimal.js";

export type Basis = "PIECE" | "DOZEN";
export type FabricLine = { name: string; composition: string; gsm: string; width: string; yarnCount: string; consumption: string; basis: Basis; unit: string; wastagePct: string; price: string; currency: string; knitting: string; dyeing: string; finishing: string; compacting: string; processing: string };
export type ItemLine = { name: string; consumption: string; basis: Basis; unit: string; wastagePct: string; price: string; currency: string };
export type AmountLine = { name: string; amount: string; basis: Basis; currency: string };
export type CommLine = { name: string; type: "AMOUNT" | "PCT_FOB"; value: string; basis: Basis; currency: string };
export type CostData = {
  fabrics: FabricLine[]; trims: ItemLine[]; cm: AmountLine[]; embellishment: AmountLine[]; commercial: CommLine[];
  rates: { currency: string; rate: string }[];
  rules: { wastage: "ADD" | "GROSS_UP"; profit: "ON_FOB" | "ON_COST" };
  profitPct: string; proposedFob: string; buyerTarget: string; note: string;
};
export type LineResult = { name: string; value: string | null; formula: string };
export type CostResult = {
  sections: Record<"fabric" | "trims" | "cm" | "embellishment" | "commercial", { lines: LineResult[]; total: string | null }>;
  manufacturing: string | null; fixedCost: string | null; targetFob: string | null; proposedFob: string | null; profit: string | null; marginPct: string | null;
  buyerDiff: string | null; proposedVsTarget: string | null; missing: string[]; currency: string;
};

export const CM_HEADS = ["Cutting", "Sewing", "Finishing", "Quality inspection", "Packing", "Factory overhead", "Other production expenses"];
export const EMB_HEADS = ["Washing", "Printing", "Embroidery"];
export const TRIM_HEADS = ["Sewing thread", "Main label", "Size label", "Care label", "Hangtag", "Price ticket", "Polybag", "Carton", "Button", "Zipper", "Elastic", "Drawcord", "Eyelet", "Interlining", "Tissue paper", "Other accessories"];
export const COMM_HEADS = ["Freight", "Bank charges", "Commission", "Insurance", "Documentation", "Commercial expenses", "Miscellaneous"];
export const blankFabric = (): FabricLine => ({ name: "", composition: "", gsm: "", width: "", yarnCount: "", consumption: "", basis: "DOZEN", unit: "kg", wastagePct: "", price: "", currency: "", knitting: "", dyeing: "", finishing: "", compacting: "", processing: "" });
export const blankCost = (currency: string): CostData => ({
  fabrics: [{ ...blankFabric(), name: "Body fabric", currency }], trims: [], cm: [], embellishment: [], commercial: [], rates: [],
  rules: { wastage: "ADD", profit: "ON_FOB" }, profitPct: "", proposedFob: "", buyerTarget: "", note: "",
});

const NUM = /^\d{1,12}(\.\d{1,8})?$/;
const dp = (d: Decimal) => d.toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
const fx4 = (d: Decimal) => dp(d).toFixed(4);

export function computeCost(data: CostData, currency: string): CostResult {
  const missing: string[] = [];
  const num = (s: string, what: string): Decimal | null => {
    const t = (s ?? "").trim();
    if (!t) { missing.push(what); return null; }
    if (!NUM.test(t)) { missing.push(`${what} (not a valid number)`); return null; }
    return new Decimal(t);
  };
  const rate = (cur: string, what: string): Decimal | null => {
    const c = (cur || "").toUpperCase();
    if (!c) { missing.push(`${what}: currency`); return null; }
    if (c === currency) return new Decimal(1);
    const r = data.rates.find((x) => x.currency.toUpperCase() === c)?.rate ?? "";
    const d = NUM.test(r) ? new Decimal(r) : null;
    if (!d || d.isZero()) { missing.push(`exchange rate for 1 ${c} in ${currency}`); return null; }
    return d;
  };
  const gross = (cons: Decimal, w: Decimal, what: string) => {
    if (data.rules.wastage === "ADD") return { q: cons.mul(w.div(100).add(1)), text: `${cons} × (1 + ${w}%)` };
    if (w.gte(100)) { missing.push(`${what}: wastage must be below 100%`); return null; }
    return { q: cons.div(new Decimal(1).sub(w.div(100))), text: `${cons} ÷ (1 − ${w}%)` };
  };
  const per = (b: Basis) => (b === "DOZEN" ? 12 : 1);
  const perText = (b: Basis) => (b === "DOZEN" ? " ÷ 12" : "");

  const material = (l: ItemLine, extra: [string, string][]): LineResult => {
    const n = l.name || "Unnamed line";
    const c = num(l.consumption, `${n}: consumption`), w = num(l.wastagePct, `${n}: wastage %`), p = num(l.price, `${n}: price`), r = rate(l.currency, n);
    // Blank processing charges mean "not applicable"; a filled one must be valid.
    const adds = extra.filter(([, v]) => v.trim()).map(([k, v]) => [k, num(v, `${n}: ${k}`)] as const);
    if (!c || !w || !p || !r || adds.some((a) => !a[1])) return { name: n, value: null, formula: "Incomplete" };
    const g = gross(c, w, n);
    if (!g) return { name: n, value: null, formula: "Incomplete" };
    const unitPrice = adds.reduce((s, a) => s.add(a[1]!), p);
    const v = g.q.mul(unitPrice).mul(r).div(per(l.basis));
    const priceText = adds.length ? `(${p} ${adds.map((a) => `+ ${a[1]} ${a[0]}`).join(" ")})` : `${p}`;
    return { name: n, value: fx4(v), formula: `${g.text} ${l.unit} × ${priceText} ${l.currency}${r.eq(1) ? "" : ` × ${r} rate`}${perText(l.basis)} = ${fx4(v)} ${currency}` };
  };
  const amount = (l: AmountLine): LineResult => {
    const n = l.name || "Unnamed line", a = num(l.amount, `${n}: amount`), r = rate(l.currency, n);
    if (!a || !r) return { name: n, value: null, formula: "Incomplete" };
    const v = a.mul(r).div(per(l.basis));
    return { name: n, value: fx4(v), formula: `${a} ${l.currency}${r.eq(1) ? "" : ` × ${r} rate`}${perText(l.basis)} = ${fx4(v)} ${currency}` };
  };
  const sum = (lines: LineResult[]) => (lines.some((l) => l.value == null) ? null : fx4(lines.reduce((s, l) => s.add(l.value!), new Decimal(0))));

  const fabric = data.fabrics.map((l) => material(l, [["knitting", l.knitting], ["dyeing", l.dyeing], ["finishing", l.finishing], ["compacting", l.compacting], ["processing", l.processing]]));
  const trims = data.trims.map((l) => material(l, []));
  const cm = data.cm.map(amount), emb = data.embellishment.map(amount);
  let pct = new Decimal(0), pctOk = true;
  const commercial = data.commercial.map((l): LineResult => {
    if (l.type === "AMOUNT") return amount({ name: l.name, amount: l.value, basis: l.basis, currency: l.currency });
    const v = num(l.value, `${l.name}: % of FOB`);
    if (!v) { pctOk = false; return { name: l.name, value: null, formula: "Incomplete" }; }
    pct = pct.add(v);
    return { name: l.name, value: "0.0000", formula: `${v}% of FOB, included in the FOB formula` };
  });
  const sections = {
    fabric: { lines: fabric, total: sum(fabric) }, trims: { lines: trims, total: sum(trims) }, cm: { lines: cm, total: sum(cm) },
    embellishment: { lines: emb, total: sum(emb) }, commercial: { lines: commercial, total: sum(commercial) },
  };
  if (!data.fabrics.length) missing.push("at least one fabric or yarn line");
  if (!data.cm.length) missing.push("at least one CM line");
  const ok = data.fabrics.length && data.cm.length && Object.values(sections).every((s) => s.total != null);
  const manufacturing = ok ? fx4(["fabric", "trims", "cm", "embellishment"].reduce((s, k) => s.add(sections[k as "cm"].total!), new Decimal(0))) : null;
  const fixed = manufacturing ? new Decimal(manufacturing).add(sections.commercial.total!) : null;

  const profitPct = num(data.profitPct, "profit %");
  let target: Decimal | null = null;
  if (fixed && profitPct && pctOk) {
    const share = data.rules.profit === "ON_FOB" ? pct.add(profitPct) : pct;
    if (share.gte(100)) missing.push("percentages of FOB must add up to less than 100%");
    else target = (data.rules.profit === "ON_FOB" ? fixed : fixed.mul(profitPct.div(100).add(1))).div(new Decimal(1).sub(share.div(100)));
  }
  const opt = (s: string, what: string) => (s.trim() ? num(s, what) : null);
  const proposed = opt(data.proposedFob, "proposed FOB"), buyer = opt(data.buyerTarget, "buyer target price");
  const profit = proposed && fixed && pctOk ? proposed.sub(fixed).sub(proposed.mul(pct).div(100)) : null;
  const margin = profit && proposed && !proposed.isZero() ? profit.div(proposed).mul(100).toFixed(2) : null;
  const quote = proposed ?? target;
  return {
    sections, manufacturing, fixedCost: fixed ? fx4(fixed) : null, targetFob: target ? fx4(target) : null, proposedFob: proposed ? fx4(proposed) : null,
    profit: profit ? fx4(profit) : null, marginPct: margin, buyerDiff: buyer && quote ? fx4(quote.sub(buyer)) : null,
    proposedVsTarget: proposed && target ? fx4(proposed.sub(target)) : null, missing: [...new Set(missing)], currency,
  };
}

export const SUMMARY_ROWS: [string, (r: CostResult) => string | null][] = [
  ["Total fabric cost", (r) => r.sections.fabric.total], ["Total accessories cost", (r) => r.sections.trims.total], ["Total CM", (r) => r.sections.cm.total],
  ["Washing / printing / embroidery", (r) => r.sections.embellishment.total], ["Manufacturing cost", (r) => r.manufacturing], ["Commercial (fixed amounts)", (r) => r.sections.commercial.total],
  ["Cost before % charges", (r) => r.fixedCost], ["Target FOB (calculated)", (r) => r.targetFob], ["Proposed FOB", (r) => r.proposedFob], ["Profit at proposed FOB", (r) => r.profit],
  ["Profit margin % of FOB", (r) => r.marginPct], ["Proposed minus calculated FOB", (r) => r.proposedVsTarget], ["Our price minus buyer target", (r) => r.buyerDiff],
];

/** Keeps only known string fields, so stored versions always have the expected shape. */
export function sanitizeCost(raw: unknown, currency: string): CostData {
  const base = blankCost(currency), x = (raw ?? {}) as Record<string, unknown>;
  const s = (v: unknown) => String(v ?? "").trim().slice(0, 200);
  const rows = <T extends object>(v: unknown, shape: T): T[] => (Array.isArray(v) ? v.slice(0, 80) : []).map((r) =>
    Object.fromEntries(Object.entries(shape).map(([k, d]) => [k, s((r as Record<string, unknown>)?.[k] ?? d)])) as T)
    .map((r) => ({ ...r, ...("basis" in r ? { basis: (r as { basis: string }).basis === "DOZEN" ? "DOZEN" : "PIECE" } : {}), ...("type" in r ? { type: (r as { type: string }).type === "PCT_FOB" ? "PCT_FOB" : "AMOUNT" } : {}) }));
  const rules = (x.rules ?? {}) as Record<string, string>;
  return {
    fabrics: rows(x.fabrics, blankFabric()), trims: rows<ItemLine>(x.trims, { name: "", consumption: "", basis: "PIECE", unit: "", wastagePct: "", price: "", currency: "" }),
    cm: rows<AmountLine>(x.cm, { name: "", amount: "", basis: "DOZEN", currency: "" }), embellishment: rows<AmountLine>(x.embellishment, { name: "", amount: "", basis: "DOZEN", currency: "" }),
    commercial: rows<CommLine>(x.commercial, { name: "", type: "AMOUNT", value: "", basis: "PIECE", currency: "" }), rates: rows(x.rates, { currency: "", rate: "" }),
    rules: { wastage: rules.wastage === "GROSS_UP" ? "GROSS_UP" : "ADD", profit: rules.profit === "ON_COST" ? "ON_COST" : "ON_FOB" },
    profitPct: s(x.profitPct), proposedFob: s(x.proposedFob), buyerTarget: s(x.buyerTarget), note: s(x.note) || base.note,
  };
}

/** Sum of the commercial lines charged as a percentage of FOB. */
export const pctOfFob = (data: CostData) => data.commercial.filter((l) => l.type === "PCT_FOB" && NUM.test(l.value.trim())).reduce((s, l) => s.add(l.value.trim()), new Decimal(0));

/** Profit and margin if the order is sold at `price`, using the saved cost. Null when the cost is incomplete or the price is not a number. */
export function marginAt(data: CostData, result: CostResult, price: string) {
  if (!result.fixedCost || !NUM.test(price.trim())) return null;
  const p = new Decimal(price.trim());
  if (p.isZero()) return null;
  const profit = p.sub(result.fixedCost).sub(p.mul(pctOfFob(data)).div(100));
  return { profit: fx4(profit), marginPct: profit.div(p).mul(100).toDecimalPlaces(2).toNumber() };
}

const scale = (v: string, by: Decimal) => (NUM.test(v.trim()) ? new Decimal(v.trim()).mul(by).toDecimalPlaces(4).toString() : v);
/** What the calculated FOB would be at other profit levels, and how sensitive it is to fabric price and CM. All from the same cost engine. */
export function scenarios(data: CostData, currency: string) {
  const base = computeCost(data, currency);
  if (!base.targetFob) return null;
  const fob = (d: CostData) => computeCost(d, currency).targetFob;
  const profits = ["5", "8", "10", "12", "15"].map((p) => ({ label: `${p}% profit`, fob: fob({ ...data, profitPct: p }) }));
  const move = (label: string, d: CostData) => { const x = fob(d); return { label, fob: x, change: x ? new Decimal(x).sub(base.targetFob!).toFixed(4) : null }; };
  const up = new Decimal("1.05"), down = new Decimal("0.95"), cmUp = new Decimal("1.1");
  const fab = (by: Decimal) => ({ ...data, fabrics: data.fabrics.map((f) => ({ ...f, price: scale(f.price, by) })) });
  return { base: base.targetFob, profits, moves: [move("Fabric price +5%", fab(up)), move("Fabric price -5%", fab(down)), move("CM +10%", { ...data, cm: data.cm.map((l) => ({ ...l, amount: scale(l.amount, cmUp) })) })] };
}

/** Reads a saved calculator result as a costing consumption. The calculators already include wastage, so the costing line gets 0% wastage. */
export function consumptionOf(results: { label: string; value: string }[]): { consumption: string; unit: string; basis: Basis } | null {
  const r = results.find((x) => /^(yarn )?per (dozen|piece)$/i.test(x.label.trim()));
  const m = r?.value.match(/^(\d+(?:\.\d+)?) ([A-Za-z]+)$/);
  return r && m ? { consumption: m[1], unit: m[2], basis: /dozen/i.test(r.label) ? "DOZEN" : "PIECE" } : null;
}
