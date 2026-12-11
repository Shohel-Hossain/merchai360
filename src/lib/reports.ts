import { cache } from "react";
import Decimal from "decimal.js";
import { db } from "./db";
import { diffDays, iso, today } from "./dates";
import { orderValue } from "./order";
import { computeCost, SUMMARY_ROWS, type CostData, type CostResult } from "./costing";
import { riskOf } from "./tna";
import { control } from "./control";
import { loadControl } from "./control-load";
import { calcBom } from "./bom";
import { pretty } from "./resources";
import type { Section } from "./export/table";

export const REPORTS: Record<string, string> = {
  "order-status": "Order status", "buyer-performance": "Buyer performance", "style-costing": "Style-wise costing", "cost-variance": "Cost variance", profitability: "Profitability",
  "daily-actions": "Daily action list", "fabric-consumption": "Fabric consumption", materials: "Material requirements", shipment: "Shipment performance", productivity: "Merchandiser productivity", approvals: "Pending approvals",
};
export type Filter = { buyerId?: string; from?: string; to?: string };

const orders = (orgId: string, f: Filter) => db.order.findMany({
  where: { orgId, ...(f.buyerId ? { buyerId: f.buyerId } : {}), shipmentDate: { ...(f.from ? { gte: new Date(f.from) } : {}), ...(f.to ? { lte: new Date(f.to) } : {}) } },
  include: { buyer: true, tna: true }, orderBy: { shipmentDate: "asc" }, relationLoadStrategy: "join",
});
const sheets = (orgId: string) => db.costSheet.findMany({ where: { orgId }, include: { versions: { orderBy: { versionNo: "asc" } } }, orderBy: { createdAt: "desc" } });
const res = (v: { result: unknown }) => v.result as CostResult;
const users = async (orgId: string) => new Map((await db.user.findMany({ where: { orgId } })).map((u) => [u.id, u.name]));

/** Money is totalled per currency; different currencies are never added together. */
export function moneyByCurrency(list: { currency: string; quantity: number; unitPrice: { toString(): string } }[]) {
  const m = new Map<string, Decimal>();
  for (const o of list) m.set(o.currency, (m.get(o.currency) ?? new Decimal(0)).add(orderValue(o.quantity, o.unitPrice)));
  return [...m].map(([c, v]) => `${v.toFixed(2)} ${c}`).join(" + ") || "0";
}

export async function buildReport(key: string, orgId: string, f: Filter = {}): Promise<Section[] | null> {
  const name = REPORTS[key];
  if (!name) return null;
  const S = (columns: string[], rows: Section["rows"]): Section[] => [{ name, columns, rows }];
  const now = today();
  if (key === "daily-actions") {
    const c = control(await loadControl(orgId, "", { buyerId: f.buyerId }), now);
    return [{ name, columns: ["Priority", "Area", "Order / style", "Action", "Date"], rows: c.actions.map((a) => [a.level, a.area, a.ref, a.text, iso(a.due)]) },
      { name: "Order health", columns: ["Health", "Order", "Buyer", "Style", "Quantity", "Shipment", "Days left", "TNA %", "Material %", "PP sample", "Costing", "Next step", "Reasons"], rows: c.orders.map((h) => [h.light, h.order.internalNo, h.order.buyer.name, h.order.styleNo, h.order.quantity, iso(h.order.shipmentDate), h.daysLeft, h.tnaPct, h.materialPct, h.pp, h.costing, h.next, h.reasons.join(". ")]) }];
  }
  if (key === "order-status") return S(["Order", "Buyer", "PO", "Style", "Quantity", "Unit price", "Value", "Currency", "Shipment", "Status", "Overdue TNA"],
    (await orders(orgId, f)).map((o) => [o.internalNo, o.buyer.name, o.buyerPo, o.styleNo, o.quantity, o.unitPrice.toString(), orderValue(o.quantity, o.unitPrice).toFixed(2), o.currency, iso(o.shipmentDate), pretty(o.status), o.tna.filter((a) => a.status !== "DONE" && a.planned < now).length]));
  if (key === "buyer-performance") {
    const list = (await orders(orgId, f)).filter((o) => o.status !== "CANCELLED"), ids = [...new Set(list.map((o) => o.buyerId))];
    return S(["Buyer", "Orders", "Pieces", "Order value", "Shipped", "Shipped on time"], ids.map((id) => { const l = list.filter((o) => o.buyerId === id), sh = l.filter((o) => o.shippedDate); return [l[0].buyer.name, l.length, l.reduce((a, o) => a + o.quantity, 0), moneyByCurrency(l), sh.length, sh.filter((o) => o.shippedDate! <= o.shipmentDate).length]; }));
  }
  if (key === "style-costing") return S(["Style", "Buyer", "Version", "Label", "Status", "Currency", ...SUMMARY_ROWS.map((r) => r[0])],
    (await sheets(orgId)).flatMap((s) => s.versions.slice(-1).map((v) => [s.styleNo, s.buyerName, v.versionNo, v.label, v.status, s.currency, ...SUMMARY_ROWS.map((r) => r[1](res(v)))])));
  if (key === "cost-variance") return S(["Style", "Currency", "First version", "Latest version", "Cost item", "First", "Latest", "Difference"],
    (await sheets(orgId)).filter((s) => s.versions.length > 1).flatMap((s) => { const a = s.versions[0], b = s.versions[s.versions.length - 1]; return SUMMARY_ROWS.map(([l, g]) => { const x = g(res(a)), y = g(res(b)); return [s.styleNo, s.currency, a.versionNo, b.versionNo, l, x, y, x != null && y != null ? new Decimal(y).sub(x).toFixed(4) : null] as Section["rows"][number]; }); }));
  if (key === "profitability") {
    const list = (await orders(orgId, f)).filter((o) => o.status !== "CANCELLED"), cs = await sheets(orgId);
    return S(["Order", "Style", "Quantity", "Unit price", "Currency", "Cost / pc", "Profit / pc", "Total profit", "Margin %", "Costing used"], list.map((o) => {
      const sheet = cs.find((s) => s.orderId === o.id && s.currency === o.currency) ?? cs.find((s) => s.styleNo === o.styleNo && s.currency === o.currency);
      const v = sheet && ([...sheet.versions].reverse().find((v) => v.status === "APPROVED") ?? sheet.versions[sheet.versions.length - 1]);
      if (!v || !res(v).fixedCost) return [o.internalNo, o.styleNo, o.quantity, o.unitPrice.toString(), o.currency, null, null, null, null, sheet ? "Costing incomplete" : "No costing in this currency"];
      // Percentage-of-FOB charges are applied to the actual order price.
      const r = computeCost({ ...(v.data as unknown as CostData), proposedFob: o.unitPrice.toString() }, o.currency);
      return [o.internalNo, o.styleNo, o.quantity, o.unitPrice.toString(), o.currency, r.profit ? new Decimal(o.unitPrice.toString()).sub(r.profit).toFixed(4) : null, r.profit, r.profit ? new Decimal(r.profit).mul(o.quantity).toFixed(2) : null, r.marginPct, `v${v.versionNo} ${v.status}`];
    }));
  }
  if (key === "fabric-consumption") return S(["Style", "Version", "Fabric", "Composition", "GSM", "Consumption", "Basis", "Unit", "Wastage %"],
    (await sheets(orgId)).flatMap((s) => s.versions.slice(-1).flatMap((v) => (v.data as unknown as CostData).fabrics.map((x) => [s.styleNo, v.versionNo, x.name, x.composition, x.gsm, x.consumption, x.basis === "DOZEN" ? "per dozen" : "per piece", x.unit, x.wastagePct]))));
  if (key === "materials") {
    const b = await db.booking.findMany({ where: { orgId, status: { not: "CANCELLED" }, ...(f.buyerId ? { order: { buyerId: f.buyerId } } : {}) }, include: { order: true, supplier: true } });
    const bom = await db.bomLine.findMany({ where: { version: { techPack: { orgId } }, status: { not: "REJECTED" } }, include: { version: { include: { techPack: true }, omit: { fileData: true } } } });
    return [{ name: "Bookings and shortage", columns: ["Order", "Material", "Item", "Supplier", "Required", "Booked", "Received", "Shortage", "Unit", "Expected", "Status"], rows: b.map((x) => [x.order.internalNo, x.materialType, x.item, x.supplier?.name ?? "", x.requiredQty.toString(), x.bookedQty.toString(), x.receivedQty.toString(), Decimal.max(0, new Decimal(x.requiredQty.toString()).sub(x.receivedQty.toString())).toString(), x.unit, iso(x.expectedDate), pretty(x.status)]) },
      { name: "BOM requirements", columns: ["Style", "Tech pack version", "Item", "Requirement", "Unit"], rows: bom.map((l) => [l.version.techPack.styleNumber, l.version.versionNo, l.item, calcBom(l, l.version.orderQty).requirement?.toString() ?? "Input required", l.unit]) }];
  }
  if (key === "shipment") return S(["Order", "Buyer", "Quantity", "Planned shipment", "Actual shipment", "Days late", "Result"],
    (await orders(orgId, f)).filter((o) => o.status !== "CANCELLED").map((o) => { const late = diffDays(o.shippedDate ?? now, o.shipmentDate); return [o.internalNo, o.buyer.name, o.quantity, iso(o.shipmentDate), iso(o.shippedDate), late > 0 ? late : 0, o.shippedDate ? (late > 0 ? "Shipped late" : "Shipped on time") : ["SHIPPED", "CLOSED"].includes(o.status) ? "Shipped, date not recorded" : late > 0 ? "Overdue" : "Open"]; }));
  if (key === "productivity") {
    const list = await orders(orgId, f), names = await users(orgId), acts = list.flatMap((o) => o.tna), samples = await db.sample.findMany({ where: { orgId } });
    return S(["Person", "Orders", "Open orders", "TNA tasks assigned", "Done", "Done on time", "Overdue", "Samples owned"], [...names].map(([id, n]) => { const o = list.filter((x) => x.merchandiserId === id), t = acts.filter((a) => a.ownerId === id); return [n, o.length, o.filter((x) => !["SHIPPED", "CLOSED", "CANCELLED"].includes(x.status)).length, t.length, t.filter((a) => a.status === "DONE").length, t.filter((a) => a.status === "DONE" && a.actual && a.actual <= a.planned).length, t.filter((a) => a.status !== "DONE" && a.planned < now).length, samples.filter((s) => s.ownerId === id).length]; }));
  }
  const [costs, samples, packs, bom, acts] = await Promise.all([
    db.costVersion.findMany({ where: { status: "SUBMITTED", sheet: { orgId } }, include: { sheet: true } }),
    db.sample.findMany({ where: { orgId, status: "SUBMITTED" } }),
    db.techPackVersion.findMany({ where: { status: "REVIEW", techPack: { orgId } }, include: { techPack: true }, omit: { fileData: true } }),
    db.bomLine.count({ where: { status: "PENDING", version: { techPack: { orgId } } } }),
    db.tnaActivity.findMany({ where: { orgId, status: { not: "DONE" }, name: { contains: "approval", mode: "insensitive" } }, include: { order: true } }),
  ]);
  return S(["Type", "Reference", "Detail", "Since / due"], [
    ...costs.map((c) => ["Costing approval", c.sheet.styleNo, `Version ${c.versionNo} ${c.label}`, iso(c.createdAt)]),
    ...samples.map((s) => ["Buyer sample approval", s.styleNo, pretty(s.type), iso(s.submittedDate)]),
    ...packs.map((p) => ["Tech pack approval", p.techPack.styleNumber, `Version ${p.versionNo}`, iso(p.createdAt)]),
    ...(bom ? [["BOM line approval", "All styles", `${bom} lines pending`, ""]] : []),
    ...acts.map((a) => ["TNA approval step", a.order.internalNo, a.name, iso(a.planned)]),
  ]);
}

export async function orderSummary(id: string, orgId: string): Promise<{ title: string; sections: Section[] } | null> {
  const o = await db.order.findFirst({ where: { id, orgId }, include: { buyer: true, tna: { orderBy: { seq: "asc" } }, samples: true, bookings: { include: { supplier: true } } } });
  if (!o) return null;
  const names = await users(orgId), cs = await db.costSheet.findMany({ where: { orgId, OR: [{ orderId: o.id }, { styleNo: o.styleNo }] }, include: { versions: { orderBy: { versionNo: "desc" }, take: 1 } } });
  const bd = o.breakdown as { color: string; sizes: { size: string; qty: number }[] }[];
  return { title: `Order summary ${o.internalNo}`, sections: [
    { name: "Order", columns: ["Field", "Value"], rows: [["Buyer", o.buyer.name], ["Buyer PO", o.buyerPo], ["Style", o.styleNo], ["Category", o.productCategory], ["Quantity", o.quantity], ["Unit price", `${o.unitPrice} ${o.currency}`], ["Total value", `${orderValue(o.quantity, o.unitPrice).toFixed(2)} ${o.currency}`], ["Order date", iso(o.orderDate)], ["Delivery date", iso(o.deliveryDate)], ["Shipment date", iso(o.shipmentDate)], ["Factory", o.factory], ["Merchandiser", names.get(o.merchandiserId ?? "") ?? ""], ["Status", pretty(o.status)], ["Revision", o.revision]] },
    { name: "Color and size breakdown", columns: ["Color", "Size", "Quantity"], rows: bd.flatMap((c) => c.sizes.map((s) => [c.color, s.size, s.qty])) },
    { name: "TNA", columns: ["Step", "Activity", "Planned", "Actual", "Status", "Alert", "Owner"], rows: o.tna.map((a) => [a.seq, a.name, iso(a.planned), iso(a.actual), pretty(a.status), riskOf(a, o.tna, today()).why, names.get(a.ownerId ?? "") ?? ""]) },
    { name: "Samples", columns: ["Type", "Status", "Required", "Submitted", "Revision", "Comments"], rows: o.samples.map((s) => [pretty(s.type), pretty(s.status), iso(s.requiredDate), iso(s.submittedDate), s.revision, s.comments]) },
    { name: "Materials", columns: ["Item", "Supplier", "Required", "Received", "Unit", "Status"], rows: o.bookings.map((b) => [b.item, b.supplier?.name ?? "", b.requiredQty.toString(), b.receivedQty.toString(), b.unit, pretty(b.status)]) },
    { name: "Costing", columns: ["Style", "Version", "Status", "Currency", "Cost before % charges", "Target FOB", "Proposed FOB", "Margin %"], rows: cs.flatMap((s) => s.versions.map((v) => [s.styleNo, v.versionNo, v.status, s.currency, res(v).fixedCost, res(v).targetFob, res(v).proposedFob, res(v).marginPct])) },
  ] };
}

/** Cached per request: the header count and the dashboard list come from the same queries. */
const recent = new Map<string, { at: number; n: number }>();
/** The header bell count is recomputed at most every 20 seconds per person: it runs on every page. The lists themselves are never delayed. */
export async function alertCount(orgId: string, userId: string) {
  const key = `${orgId}:${userId}`, hit = recent.get(key);
  if (hit && Date.now() - hit.at < 20000) return hit.n;
  const n = (await alerts(orgId, userId)).length;
  if (recent.size > 500) recent.clear();
  recent.set(key, { at: Date.now(), n });
  return n;
}
export const alerts = cache(async (orgId: string, userId: string) => {
  const now = today(), soon = new Date(now.getTime() + 14 * 86400000);
  const open = ["NEW", "CONFIRMED", "IN_PRODUCTION"] as const;
  const [acts, ships, rem, samples, bookings, costs] = await Promise.all([
    db.tnaActivity.findMany({ where: { orgId, status: { not: "DONE" }, order: { status: { in: [...open] } } }, include: { order: { include: { tna: true } } }, orderBy: { planned: "asc" } }),
    db.order.findMany({ where: { orgId, status: { in: [...open] }, shipmentDate: { lte: soon } }, orderBy: { shipmentDate: "asc" } }),
    db.reminder.findMany({ where: { orgId, userId, done: false, due: { lte: now } }, orderBy: { due: "asc" } }),
    db.sample.findMany({ where: { orgId, status: { in: ["REQUESTED", "IN_PROGRESS", "REJECTED"] }, requiredDate: { lt: now } } }),
    db.booking.findMany({ where: { orgId, status: { in: ["REQUISITION", "BOOKED", "PARTIAL"] }, expectedDate: { lt: now } }, include: { order: true } }),
    db.costVersion.count({ where: { status: "SUBMITTED", sheet: { orgId } } }),
  ]);
  const list: { level: "HIGH" | "MEDIUM" | "LOW"; text: string; href: string }[] = [];
  for (const a of acts) { const r = riskOf(a, a.order.tna, now); if (r.risk === "OVERDUE" || r.risk === "AT_RISK" || r.risk === "DUE_SOON") list.push({ level: r.risk === "OVERDUE" ? "HIGH" : r.risk === "AT_RISK" ? "MEDIUM" : "LOW", text: `${a.order.internalNo}: ${a.name}. ${r.why}`, href: `/tna/${a.orderId}` }); }
  for (const o of ships) list.push({ level: o.shipmentDate < now ? "HIGH" : "MEDIUM", text: `${o.internalNo}: shipment ${o.shipmentDate < now ? "date passed" : "due"} ${iso(o.shipmentDate)}`, href: `/orders/${o.id}` });
  for (const r of rem) list.push({ level: "MEDIUM", text: `Reminder: ${r.title} (${iso(r.due)})`, href: "/notifications" });
  for (const s of samples) list.push({ level: "HIGH", text: `Sample overdue: ${s.styleNo} ${pretty(s.type)}`, href: `/samples/${s.id}` });
  for (const b of bookings) list.push({ level: "MEDIUM", text: `Material late: ${b.item} for ${b.order.internalNo}`, href: `/bookings/${b.id}` });
  if (costs) list.push({ level: "LOW", text: `${costs} costing version(s) waiting for approval`, href: "/reports/approvals" });
  const rank = { HIGH: 0, MEDIUM: 1, LOW: 2 };
  return list.sort((a, b) => rank[a.level] - rank[b.level]);
});
