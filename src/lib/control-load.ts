import "server-only";
import { cache } from "react";
import { db } from "./db";
import { today } from "./dates";
import type { Input } from "./control";

/** Cached per request, so the header, the dashboard and the briefing share one set of queries. */
export const loadControl = (orgId: string, userId: string, f: { buyerId?: string; ownerId?: string } = {}) => cached(orgId, userId, f.buyerId ?? "", f.ownerId ?? "");
const cached = cache((orgId: string, userId: string, buyerId: string, ownerId: string) => load(orgId, userId, { buyerId: buyerId || undefined, ownerId: ownerId || undefined }));

async function load(orgId: string, userId: string, f: { buyerId?: string; ownerId?: string }) {
  const orderWhere = { ...(f.buyerId ? { buyerId: f.buyerId } : {}), ...(f.ownerId ? { merchandiserId: f.ownerId } : {}) };
  const scoped = Object.keys(orderWhere).length > 0;
  const [orders, samples, bookings, sheets, packs, reminders, production, inspections, lcs, tpAll] = await Promise.all([
    db.order.findMany({ where: { orgId, ...orderWhere }, include: { buyer: true, tna: true }, orderBy: { shipmentDate: "asc" }, relationLoadStrategy: "join" }),
    db.sample.findMany({ where: { orgId, ...(scoped ? { order: orderWhere } : {}) } }),
    db.booking.findMany({ where: { orgId, ...(scoped ? { order: orderWhere } : {}) } }),
    db.costSheet.findMany({ where: { orgId }, select: { id: true, orderId: true, styleNo: true, currency: true, versions: { select: { versionNo: true, status: true, data: true, result: true } } } }),
    db.techPackVersion.findMany({ where: { status: "REVIEW", techPack: { orgId } }, select: { id: true, versionNo: true, techPack: { select: { styleNumber: true } } } }),
    db.reminder.findMany({ where: { orgId, userId, done: false, due: { lte: new Date(today().getTime() + 14 * 86400000) } } }),
    db.productionEntry.findMany({ where: { orgId, ...(scoped ? { order: orderWhere } : {}) } }),
    db.inspection.findMany({ where: { orgId, ...(scoped ? { order: orderWhere } : {}) }, orderBy: [{ date: "asc" }, { createdAt: "asc" }] }),
    db.letterOfCredit.findMany({ where: { orgId, ...(scoped ? { order: orderWhere } : {}) } }),
    db.techPack.findMany({ where: { orgId }, select: { id: true, buyerName: true, styleNumber: true, versions: { orderBy: { versionNo: "desc" }, select: { id: true, versionNo: true, status: true, _count: { select: { items: { where: { status: "PENDING" } }, issues: { where: { resolved: false } }, questions: { where: { include: true, answer: "" } } } } } } } }),
  ]);
  const techPacks = tpAll.filter((p) => p.versions.length).map((p) => { const l = p.versions[0], a = p.versions.find((v) => v.status === "APPROVED"); return { id: l.id, techPackId: p.id, buyer: p.buyerName, styleNo: p.styleNumber, latestNo: l.versionNo, latestStatus: l.status, approvedNo: a?.versionNo ?? null, pending: l._count.items, open: l._count.issues, unanswered: l._count.questions }; });
  // With a buyer or merchandiser filter, style-level records that cannot be attributed are left out.
  const ids = new Set(orders.map((o) => o.id));
  const input: Input = { techPacks, orders, samples, bookings, reminders, production, inspections, lcs, sheets: scoped ? sheets.filter((s) => s.orderId && ids.has(s.orderId)) : sheets, packs: scoped ? [] : packs.map((p) => ({ id: p.id, versionNo: p.versionNo, styleNo: p.techPack.styleNumber })) };
  return input;
}
