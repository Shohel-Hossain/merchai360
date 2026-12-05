import "server-only";
import { db } from "./db";
import { audit } from "./audit";
import { iso, today } from "./dates";
import { generate, STANDARD_TNA, type TemplateRow } from "./tna";
import { completable, UNDATED } from "./tna-facts";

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
    const rows = (t ? t.activities : STANDARD_TNA) as unknown as TemplateRow[];
    await db.tnaActivity.createMany({ data: generate(rows, o.shipmentDate).map((a) => ({ ...a, orgId: user.orgId, orderId, ownerId: o!.merchandiserId })) });
    await audit(user, "tna.auto-create", "order", orderId, undefined, { template: t?.name ?? "Standard" });
    out.calendars = 1; o = (await find())!;
  }
  for (const d of completable(o.tna, o, today())) {
    const a = o.tna.find((x) => x.seq === d.seq)!;
    const r = await db.tnaActivity.updateMany({ where: { id: a.id, status: { not: "DONE" } }, data: { status: "DONE", actual: d.date, notes: [a.notes, `Auto: ${d.because}${d.recorded ? "" : ` (${UNDATED})`}`].filter(Boolean).join(". ").slice(0, 500) } });
    if (r.count) { await audit(user, "tna.auto-done", "order", orderId, { status: a.status }, { name: a.name, actual: iso(d.date), because: d.because }); out.steps++; }
  }
  return out;
}

export async function automateAll(user: User) {
  const list = await db.order.findMany({ where: { orgId: user.orgId, status: { not: "CANCELLED" } }, select: { id: true }, take: 300 });
  const total = { orders: list.length, calendars: 0, steps: 0 };
  for (const o of list) { const r = await automateOrder(user, o.id); total.calendars += r.calendars; total.steps += r.steps; }
  return total;
}
