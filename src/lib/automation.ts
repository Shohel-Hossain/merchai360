import "server-only";
import { db } from "./db";
import { audit } from "./audit";
import { iso, today } from "./dates";
import { generate, STANDARD_TNA, type TemplateRow } from "./tna";
import { completable, UNDATED } from "./tna-facts";
import type { Input } from "./control";

type User = Parameters<typeof audit>[0];
const OPEN = ["NEW", "CONFIRMED", "IN_PRODUCTION"];

/** Brings one order up to date: creates a missing TNA calendar and ticks steps proven by records. */
export async function automateOrder(user: User, orderId: string) {
  const find = () => db.order.findFirst({ where: { id: orderId, orgId: user.orgId }, include: { tna: { orderBy: { seq: "asc" } }, samples: true, bookings: true } });
  let o = await find();
  const out = { calendars: 0, steps: 0 };
  if (!o || o.status === "CANCELLED") return out;
  if (!o.tna.length && OPEN.includes(o.status)) {
    // The buyer's own template wins over the standard one.
    const t = await db.tnaTemplate.findFirst({ where: { orgId: user.orgId, buyerId: o.buyerId }, orderBy: { createdAt: "desc" } });
    const data = generate((t ? t.activities : STANDARD_TNA) as unknown as TemplateRow[], o.shipmentDate).map((x) => ({ ...x, orgId: user.orgId, orderId, ownerId: o!.merchandiserId }));
    // The lock stops two dashboards opened at the same moment from creating the calendar twice.
    const made = await db.$transaction(async (tx) => {
      await tx.$executeRaw`select pg_advisory_xact_lock(hashtext(${orderId}))`;
      if (await tx.tnaActivity.count({ where: { orderId } })) return false;
      await tx.tnaActivity.createMany({ data });
      return true;
    });
    if (made) { await audit(user, "tna.auto-create", "order", orderId, undefined, { template: t?.name ?? "Standard" }); out.calendars = 1; }
    o = (await find())!;
  }
  for (const d of completable(o.tna, o, today())) {
    const a = o.tna.find((x) => x.seq === d.seq)!;
    const r = await db.tnaActivity.updateMany({ where: { id: a.id, status: { not: "DONE" } }, data: { status: "DONE", actual: d.date, notes: [a.notes, `Auto: ${d.because}${d.recorded ? "" : ` (${UNDATED})`}`].filter(Boolean).join(". ").slice(0, 500) } });
    if (r.count) { await audit(user, "tna.auto-done", "order", orderId, { status: a.status }, { name: a.name, actual: iso(d.date), because: d.because }); out.steps++; }
  }
  return out;
}

/** Catches up anything the save hooks did not see: older orders, imported data, sample data. Returns what changed. */
export async function catchUp(user: User, input: Input) {
  const now = today(), total = { calendars: 0, steps: 0 };
  const pending = input.orders.filter((o) => o.status !== "CANCELLED" && ((!o.tna.length && OPEN.includes(o.status)) ||
    completable(o.tna, { status: o.status, shippedDate: o.shippedDate, samples: input.samples.filter((s) => s.orderId === o.id).map((s) => ({ ...s, decisionDate: s.decisionDate ?? null })), bookings: input.bookings.filter((b) => b.orderId === o.id).map((b) => ({ ...b, bookingDate: b.bookingDate ?? null })) }, now).length > 0));
  // A bounded batch per visit; the next refresh continues.
  for (const o of pending.slice(0, 25)) {
    try { const r = await automateOrder(user, o.id); total.calendars += r.calendars; total.steps += r.steps; } catch (e) { console.error(e); }
  }
  return total;
}
