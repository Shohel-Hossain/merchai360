/** Tech pack follow-up rules and the measurement sheet. Pure. Nothing here approves or changes a specification. */
import { addDays, diffDays } from "./dates";
import type { Section } from "./export/table";

export type TP = { id: string; techPackId: string; buyer: string; styleNo: string; latestNo: number; latestStatus: string; approvedNo: number | null; pending: number; open: number; unanswered: number };
export type TOrder = { id: string; internalNo: string; styleNo: string; status: string; shipmentDate: Date; buyer: { name: string }; techPackId?: string | null };
export type TAction = { level: "HIGH" | "MEDIUM" | "LOW"; area: "Tech pack"; ref: string; text: string; due: Date | null; href: string };

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
/** The tech pack of an order: the linked one, otherwise the single pack with the same style and buyer. Two matches are ambiguous, so none. */
export function matchPack(o: TOrder, tps: TP[]): TP | null {
  if (o.techPackId) return tps.find((t) => t.techPackId === o.techPackId) ?? null;
  const m = tps.filter((t) => same(t.styleNo, o.styleNo) && same(t.buyer, o.buyer.name));
  return m.length === 1 ? m[0] : null;
}

export function techPackActions(orders: TOrder[], tps: TP[], now: Date): TAction[] {
  const out: TAction[] = [], seen = new Set<string>();
  for (const o of orders) {
    if (["SHIPPED", "CANCELLED", "CLOSED"].includes(o.status)) continue;
    const days = diffDays(o.shipmentDate, now), soon = o.shipmentDate <= addDays(now, 45);
    const t = matchPack(o, tps), ref = o.internalNo;
    if (!t) { out.push({ level: soon ? "HIGH" : "MEDIUM", area: "Tech pack", ref, text: `No tech pack for style ${o.styleNo}: upload it`, due: o.shipmentDate, href: `/upload` }); continue; }
    if (seen.has(t.techPackId)) continue;
    seen.add(t.techPackId);
    const href = `/versions/${t.id}`;
    if (t.approvedNo == null) out.push({ level: soon ? "HIGH" : "MEDIUM", area: "Tech pack", ref, text: `Specifications not approved yet (v${t.latestNo}, ${t.pending} entries to review, ${t.open} open issues); shipment in ${days} days`, due: o.shipmentDate, href });
    else if (t.latestNo > t.approvedNo) out.push({ level: "HIGH", area: "Tech pack", ref, text: `Version ${t.latestNo} uploaded after v${t.approvedNo} was approved: review the changes, then recheck the BOM and costing`, due: null, href });
    if (t.unanswered > 0) out.push({ level: "LOW", area: "Tech pack", ref, text: `${t.unanswered} buyer question${t.unanswered > 1 ? "s" : ""} without an answer`, due: null, href: `${href}?tab=questions` });
  }
  return out;
}

type Item = { label: string; key: string; size: string; value: string; unit: string; tolPlus: string; tolMinus: string };
const ORDER = ["XXS", "XS", "S", "M", "L", "XL", "XXL", "XXXL", "2XL", "3XL"];
const rank = (s: string) => { const i = ORDER.indexOf(s.trim().toUpperCase()); return i < 0 ? 100 : i; };
/** One row per measurement point, one column per size. A value is shown only where the tech pack gave one. */
export function measurementSheet(items: Item[]): Section {
  const sizes = [...new Set(items.map((i) => i.size.trim()).filter(Boolean))].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b, "en", { numeric: true }));
  const pts = new Map<string, { label: string; unit: string; tol: string; v: Map<string, string> }>();
  for (const i of items) {
    const k = i.key || i.label, p = pts.get(k) ?? { label: i.label, unit: i.unit, tol: "", v: new Map() };
    if (!p.tol && (i.tolPlus || i.tolMinus)) p.tol = `+${i.tolPlus || "?"} / -${i.tolMinus || "?"}`;
    p.v.set(i.size.trim(), i.value); pts.set(k, p);
  }
  return { name: "Measurements", columns: ["Point of measure", "Unit", "Tolerance", ...sizes], rows: [...pts.values()].map((p) => [p.label, p.unit, p.tol, ...sizes.map((s) => p.v.get(s) ?? "")]) };
}
