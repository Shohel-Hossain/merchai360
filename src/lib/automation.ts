import "server-only";
import { db } from "./db";
import { audit } from "./audit";
import { iso, today } from "./dates";
import { generate, STANDARD_TNA, type TemplateRow } from "./tna";
import { hasWork, planOrder, tickNote, type OrderState, type RuleSettings } from "./rules";
import type { CostData } from "./costing";
import type { Prisma } from "@/generated/prisma/client";

type User = Parameters<typeof audit>[0];
export type Outcome = { calendars: number; steps: number; samples: number; bookings: number; updates: number };
const none = (): Outcome => ({ calendars: 0, steps: 0, samples: 0, bookings: 0, updates: 0 });
export const describe = (r: Outcome) => [r.calendars && `${r.calendars} TNA calendar(s) created`, r.steps && `${r.steps} TNA step(s) ticked`, r.samples && `${r.samples} sample(s) requested`, r.bookings && `${r.bookings} requisition(s) drafted`, r.updates && `${r.updates} status(es) updated`].filter(Boolean).join(", ");

/** Reads orders with everything the rules look at, in a fixed number of queries. */
async function states(c: Prisma.TransactionClient, orgId: string, ids?: string[]) {
  // One at a time: inside a transaction these share a single connection.
  const org = await c.organization.findUnique({ where: { id: orgId }, select: { settings: true } });
  const orders = await c.order.findMany({ where: { orgId, status: { not: "CANCELLED" }, ...(ids ? { id: { in: ids } } : {}) }, include: { buyer: true, tna: { orderBy: { seq: "asc" } }, samples: true, bookings: true, production: true, inspections: true }, orderBy: { shipmentDate: "desc" }, take: 300 });
  const sheets = await c.costSheet.findMany({ where: { orgId, versions: { some: { status: "APPROVED" } } }, include: { versions: { where: { status: "APPROVED" }, orderBy: { versionNo: "desc" }, take: 1 } } });
  const markers = await c.auditLog.findMany({ where: { orgId, action: { in: ["auto.samples", "auto.bookings", "auto.resubmit"] }, entityId: { in: orders.flatMap((o) => [o.id, ...o.samples.map((s) => s.id)]) } }, select: { action: true, entityId: true } });
  const tpIds = [...new Set(orders.map((o) => o.techPackId).filter((x): x is string => !!x))];
  const bomVersions = tpIds.length ? await c.techPackVersion.findMany({ where: { techPackId: { in: tpIds }, status: "APPROVED" }, orderBy: { versionNo: "desc" }, select: { techPackId: true, versionNo: true, bomLines: { where: { status: "CONFIRMED" }, select: { item: true, category: true, consumption: true, wastagePct: true, unit: true, color: true } } } }) : [];
  const list = orders.map((o) => {
    const bv = bomVersions.find((v) => v.techPackId === o.techPackId);
    const sheet = sheets.find((s) => s.orderId === o.id) ?? sheets.find((s) => !s.orderId && s.styleNo === o.styleNo && (!s.buyerName || s.buyerName.toLowerCase() === o.buyer.name.toLowerCase()));
    const state: OrderState = { ...o, costing: sheet ? { versionNo: sheet.versions[0].versionNo, data: sheet.versions[0].data as unknown as CostData } : null, bom: bv && bv.bomLines.length ? { versionNo: bv.versionNo, lines: bv.bomLines } : null };
    return { order: o, state };
  });
  return { settings: (org?.settings as { automation?: RuleSettings } | null)?.automation, done: new Set(markers.map((m) => `${m.action}:${m.entityId}`)), list };
}

/** Applies the rules to one order. Safe to call at any time and from several places at once. */
export async function automateOrder(user: User, orderId: string): Promise<Outcome> {
  return db.$transaction(async (tx) => {
    // The lock stops two screens opened at the same moment from creating the same records twice.
    await tx.$executeRaw`select pg_advisory_xact_lock(hashtext(${orderId}))`;
    const out = none(), now = today();
    // Link the order to its tech pack when exactly one has the same style and buyer. A person can still change the link.
    const ord = await tx.order.findFirst({ where: { id: orderId, orgId: user.orgId }, select: { techPackId: true, styleNo: true, buyer: { select: { name: true } } } });
    if (ord && !ord.techPackId) {
      const m = await tx.techPack.findMany({ where: { orgId: user.orgId, styleNumber: { equals: ord.styleNo.trim(), mode: "insensitive" }, buyerName: { equals: ord.buyer.name.trim(), mode: "insensitive" } }, select: { id: true } });
      if (m.length === 1) { await tx.order.update({ where: { id: orderId }, data: { techPackId: m[0].id } }); await audit(user, "order.auto-link-techpack", "order", orderId, undefined, { techPackId: m[0].id }, tx); }
    }
    let s = await states(tx, user.orgId, [orderId]);
    if (!s.list.length) return out;
    let { order: o, state } = s.list[0];
    let plan = planOrder(state, s.settings, s.done, now);
    if (plan.calendar) {
      // The buyer's own template wins over the standard one.
      const t = await tx.tnaTemplate.findFirst({ where: { orgId: user.orgId, buyerId: o.buyerId }, orderBy: { createdAt: "desc" } });
      await tx.tnaActivity.createMany({ data: generate((t ? t.activities : STANDARD_TNA) as unknown as TemplateRow[], o.shipmentDate).map((a) => ({ ...a, orgId: user.orgId, orderId, ownerId: o.merchandiserId })) });
      await audit(user, "tna.auto-create", "order", orderId, undefined, { template: t?.name ?? "Standard" }, tx);
      out.calendars = 1;
      s = await states(tx, user.orgId, [orderId]); ({ order: o, state } = s.list[0]);
      plan = planOrder(state, s.settings, s.done, now);
    }
    for (const u of plan.bookingUpdates) { await tx.booking.update({ where: { id: u.id }, data: { status: u.to as "BOOKED" } }); await audit(user, "booking.auto-status", "booking", u.id, { status: u.from }, { status: u.to }, tx); out.updates++; }
    if (plan.newBookings.length) {
      await tx.booking.createMany({ data: plan.newBookings.map((b) => ({ ...b, orgId: user.orgId, orderId })) });
      await audit(user, "auto.bookings", "order", orderId, undefined, plan.newBookings, tx);
      out.bookings = plan.newBookings.length;
    }
    for (const { marker, ...x } of plan.newSamples) await tx.sample.create({ data: { ...x, type: x.type as "PP", orgId: user.orgId, orderId } });
    for (const m of new Map(plan.newSamples.map((x) => [x.marker.entityId, x.marker])).values()) await audit(user, m.action, m.action === "auto.samples" ? "order" : "sample", m.entityId, undefined, { orderId }, tx);
    out.samples = plan.newSamples.length;
    for (const d of plan.ticks) {
      const a = o.tna.find((x) => x.seq === d.seq)!;
      const r = await tx.tnaActivity.updateMany({ where: { id: a.id, status: { not: "DONE" } }, data: { status: "DONE", actual: d.date, notes: [a.notes, tickNote(d)].filter(Boolean).join(". ").slice(0, 500) } });
      if (r.count) { await audit(user, "tna.auto-done", "order", orderId, { status: a.status }, { name: a.name, actual: iso(d.date), because: d.because }, tx); out.steps++; }
    }
    if (plan.status) {
      await tx.order.update({ where: { id: orderId }, data: { status: plan.status as "SHIPPED", revision: { increment: 1 } } });
      await audit(user, "order.auto-status", "order", orderId, { status: o.status }, { status: plan.status }, tx);
      out.updates++;
    }
    return out;
  }, { timeout: 30_000 });
}

const add = (a: Outcome, b: Outcome) => { for (const k of Object.keys(a) as (keyof Outcome)[]) a[k] += b[k]; return a; };

/** Catches up anything the save hooks did not see: older orders, imported data, newly approved costings, changed settings. */
const lastCatchUp = new Map<string, number>();
/** Runs the automation over open orders. Page visits are throttled to once every two minutes per organization, because the scan reads every open order; explicit actions pass force. */
export async function catchUp(user: User, limit = 25, force = false): Promise<Outcome> {
  if (!force && Date.now() - (lastCatchUp.get(user.orgId) ?? 0) < 120000) return none();
  lastCatchUp.set(user.orgId, Date.now());
  const s = await states(db, user.orgId), now = today(), total = none();
  // A bounded batch per visit; the next refresh continues.
  for (const { order } of s.list.filter((x) => hasWork(planOrder(x.state, s.settings, s.done, now))).slice(0, limit)) {
    try { add(total, await automateOrder(user, order.id)); } catch (e) { console.error(e); }
  }
  return total;
}
