"use server";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { requireUser } from "@/lib/auth";
import { back, guard, message, str } from "@/lib/action";
import { today, iso, parseDate } from "@/lib/dates";
import { REOPENED } from "@/lib/tna-facts";
import { automateOrder } from "@/lib/automation";
import { planImport, type ImportOrder } from "@/lib/order-import";
import { readSheets } from "@/lib/sheet-file";
import { guestUpload } from "@/lib/guest-limits";
import type { Value } from "@/lib/sheets";

const need = (ok: unknown, msg: string) => { if (!ok) throw new Error(msg); };

/** One-click updates from the dashboard. Each records what the person just said happened; none approves anything. */
export async function quickUpdate(form: FormData) {
  const user = await requireUser("edit");
  const kind = str(form, "kind", 10), id = str(form, "id", 40), ret = str(form, "ret", 300);
  const path = /^\/dashboard(\?[\w=&%.-]*)?$/.test(ret) ? ret : "/dashboard";
  let note = "";
  await guard(path, async () => {
    if (kind === "tna") {
      const a = await db.tnaActivity.findFirst({ where: { id, orgId: user.orgId } }); need(a, "Step not found.");
      const up = a!.dependsOn == null ? null : await db.tnaActivity.findFirst({ where: { orderId: a!.orderId, seq: a!.dependsOn } });
      need(!up || up.status === "DONE", `Complete "${up?.name}" first.`);
      const notes = a!.notes.replace(new RegExp(`${REOPENED}(\\. )?`), "");
      const r = await db.tnaActivity.updateMany({ where: { id, status: { not: "DONE" } }, data: { status: "DONE", actual: today(), notes } });
      if (r.count) await audit(user, "tna.update", "order", a!.orderId, a, { name: a!.name, status: "DONE", actual: iso(today()) });
      await automateOrder(user, a!.orderId);
      note = `Marked done today: ${a!.name}. Wrong date or a mistake? Change it in the TNA calendar.`;
    } else if (kind === "sample") {
      const s = await db.sample.findFirst({ where: { id, orgId: user.orgId } }); need(s, "Sample not found.");
      const r = await db.sample.updateMany({ where: { id, orgId: user.orgId, status: { in: ["REQUESTED", "IN_PROGRESS"] } }, data: { status: "SUBMITTED", submittedDate: today() } });
      need(r.count, "This sample was already updated.");
      await audit(user, "sample.update", "sample", id, s, { status: "SUBMITTED", submittedDate: iso(today()) });
      if (s!.orderId) await automateOrder(user, s!.orderId);
      note = "Sample marked as submitted today.";
    } else if (kind === "reminder") {
      await db.reminder.updateMany({ where: { id, orgId: user.orgId, userId: user.id }, data: { done: true } });
      note = "Reminder closed.";
    } else if (kind === "remind") {
      const title = str(form, "title", 200), due = parseDate(str(form, "due"), "Date"); need(title && due, "Write the task and pick a date.");
      await db.reminder.create({ data: { orgId: user.orgId, userId: user.id, title, due: due!, link: "" } });
      note = "Reminder added.";
    } else need(false, "Unknown action.");
  });
  back(path, note, "notice");
}

export type Preview = { error?: string; rows?: Value[][]; orders?: (ImportOrder & { exists: boolean; newBuyer: boolean })[]; errors?: string[] };
const GUEST_ORDER_CAP = 300;

async function check(orgId: string, rows: Value[][], guest: boolean) {
  const plan = planImport(rows, guest ? 50 : 200);
  const [orders, buyers] = await Promise.all([db.order.findMany({ where: { orgId }, select: { internalNo: true } }), db.buyer.findMany({ where: { orgId } })]);
  const taken = new Set(orders.map((o) => o.internalNo.toLowerCase())), known = new Map(buyers.map((b) => [b.name.toLowerCase(), b.id]));
  return { errors: plan.errors, known, total: orders.length, orders: plan.orders.map((o) => ({ ...o, exists: taken.has(o.internalNo.toLowerCase()), newBuyer: !known.has(o.buyer.toLowerCase()) })) };
}

export async function previewImport(form: FormData): Promise<Preview> {
  try {
    const user = await requireUser("edit");
    const file = form.get("file"); need(file instanceof File && file.size, "Choose a file.");
    const f = file as File; need(f.size <= 1048576, "The file must be 1 MB or smaller.");
    await guestUpload(user, 0);
    const rows = (await readSheets(f.name, new Uint8Array(await f.arrayBuffer())))[0].rows.slice(0, 1001).map((r) => r.slice(0, 30));
    const c = await check(user.orgId, rows, user.role === "GUEST");
    return { rows, orders: c.orders, errors: c.errors };
  } catch (e) { console.error(e); return { error: message(e) }; }
}

/** The rows are validated again here: what the browser sends back is not trusted. Existing orders are never overwritten. */
export async function runImport(rows: Value[][]): Promise<{ error?: string }> {
  const user = await requireUser("edit");
  let made = 0;
  try {
    need(Array.isArray(rows) && rows.length <= 1001 && rows.every((r) => Array.isArray(r) && r.length <= 30) && JSON.stringify(rows).length <= 600_000, "The file is too large.");
    const c = await check(user.orgId, rows, user.role === "GUEST");
    const fresh = c.orders.filter((o) => !o.exists); need(fresh.length, "There are no new orders to add.");
    need(user.role !== "GUEST" || c.total + fresh.length <= GUEST_ORDER_CAP, "The guest space is full. Sign in with an account to add more orders.");
    const ids: string[] = [];
    await db.$transaction(async (tx) => {
      for (const { exists: _e, newBuyer: _n, buyer, orderDate, shipmentDate, ...o } of fresh) {
        let buyerId = c.known.get(buyer.toLowerCase());
        if (!buyerId) { buyerId = (await tx.buyer.create({ data: { orgId: user.orgId, name: buyer } })).id; c.known.set(buyer.toLowerCase(), buyerId); }
        const x = await tx.order.create({ data: { ...o, orgId: user.orgId, buyerId, merchandiserId: user.role === "GUEST" ? null : user.id, orderDate: parseDate(orderDate)!, shipmentDate: parseDate(shipmentDate)! } });
        ids.push(x.id);
        await audit(user, "order.import", "order", x.id, undefined, { internalNo: o.internalNo, quantity: o.quantity }, tx);
      }
    }, { timeout: 60_000 });
    made = ids.length;
    for (const id of ids) { try { await automateOrder(user, id); } catch (e) { console.error(e); } }
  } catch (e) { console.error(e); return { error: (e as { code?: string }).code === "P2002" ? "An order or buyer in this file was just added by someone else. Preview the file again." : message(e) }; }
  return back("/dashboard?tab=orders", `${made} order(s) added, with TNA calendars.`, "notice");
}
