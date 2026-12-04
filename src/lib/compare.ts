import { norm, type ItemLike } from "./analysis";
import { convertLength, parseMeasure } from "./units";

export type Change = {
  type: "ADDED" | "REMOVED" | "CHANGED"; kind: string; name: string; size: string;
  before: string; after: string; delta: string; beyondTolerance: boolean | null;
};

const show = (i: ItemLike) => {
  const tol = i.kind === "MEASUREMENT" && (i.tolPlus || i.tolMinus) ? ` (+${i.tolPlus || "?"} / -${i.tolMinus || "?"})` : "";
  return `${i.value} ${i.unit}`.trim() + tol;
};
const idOf = (i: ItemLike) =>
  i.kind === "MEASUREMENT" ? `M|${norm(i.key || i.label)}|${norm(i.size)}` :
  i.kind === "BOM" ? `B|${norm(i.label)}|${norm(i.subject)}` : `F|${i.key}|${norm(i.subject)}|${i.key === "other" ? norm(i.label) : ""}`;

function group(items: ItemLike[]) {
  const m = new Map<string, ItemLike[]>();
  for (const i of items) if (i.status !== "REJECTED") m.set(idOf(i), [...(m.get(idOf(i)) ?? []), i]);
  return m;
}

export function compareItems(oldItems: ItemLike[], newItems: ItemLike[]): Change[] {
  const a = group(oldItems), b = group(newItems), out: Change[] = [];
  for (const id of new Set([...a.keys(), ...b.keys()])) {
    const x = a.get(id) ?? [], y = b.get(id) ?? [];
    const sx = x.map(show).sort().join("; "), sy = y.map(show).sort().join("; ");
    if (x.length && y.length && norm(sx) === norm(sy)) continue;
    const i = (y[0] ?? x[0])!;
    const c: Change = {
      type: !x.length ? "ADDED" : !y.length ? "REMOVED" : "CHANGED", kind: i.kind,
      name: i.subject && i.kind !== "MEASUREMENT" ? `${i.label} (${i.subject})` : i.label, size: i.size,
      before: sx, after: sy, delta: "", beyondTolerance: null,
    };
    if (c.type === "CHANGED" && i.kind === "MEASUREMENT" && x.length === 1 && y.length === 1) {
      const o = parseMeasure(x[0].value), n = parseMeasure(y[0].value);
      const unit = y[0].unit;
      const oc = o && (norm(x[0].unit) === norm(unit) ? o : convertLength(o, x[0].unit, unit));
      if (oc && n) {
        const d = n.sub(oc).toDecimalPlaces(4);
        if (d.isZero() && x[0].tolPlus === y[0].tolPlus && x[0].tolMinus === y[0].tolMinus && norm(x[0].unit) !== norm(unit)) continue;
        c.delta = `${d.isPositive() && !d.isZero() ? "+" : ""}${d} ${unit}`.trim();
        const tol = parseMeasure((d.isNegative() ? x[0].tolMinus : x[0].tolPlus).replace(/^-/, ""));
        const tc = tol && (norm(x[0].unit) === norm(unit) ? tol : convertLength(tol, x[0].unit, unit));
        c.beyondTolerance = tc ? d.abs().gt(tc) : null;
      }
    }
    out.push(c);
  }
  return out.sort((p, q) => p.kind.localeCompare(q.kind) || p.name.localeCompare(q.name) || p.size.localeCompare(q.size));
}
