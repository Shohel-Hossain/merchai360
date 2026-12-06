"use server";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { requireUser } from "@/lib/auth";
import { back, guard, message, str } from "@/lib/action";
import { today, iso, parseDate } from "@/lib/dates";
import { REOPENED } from "@/lib/tna-facts";
import { automateOrder, describe } from "@/lib/automation";
import { STAGES } from "@/lib/production";
import { judge, MAJOR_AQL, plan, STAGES as INSPECTION } from "@/lib/aql";
import { planImport, type ImportOrder } from "@/lib/order-import";
import { parseCostRows } from "@/lib/costing-import";
import { readSheets } from "@/lib/sheet-file";
import { guestUpload } from "@/lib/guest-limits";
import { blankFabric, computeCost, consumptionOf, sanitizeCost } from "@/lib/costing";
import { startCosting } from "@/lib/costing-start";
import type { OrgSettings } from "@/lib/fx";
import { redirect } from "next/navigation";
import type { Prisma } from "@/generated/prisma/client";
const json = (v: unknown) => JSON.parse(JSON.stringify(v)) as Prisma.InputJsonValue;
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
    } else if (kind === "costing") {
      const o = await db.order.findFirst({ where: { id, orgId: user.orgId }, include: { buyer: true } }); need(o, "Order not found.");
      const have = await db.costSheet.findFirst({ where: { orgId: user.orgId, OR: [{ orderId: id }, { styleNo: o!.styleNo }] } });
      if (have) redirect(`/costing/${have.id}`);
      // Newest costing of the same buyer and product type is the starting point; otherwise preset and tech-pack BOM.
      const bomVer = o!.techPackId ? await db.techPackVersion.findFirst({ where: { techPackId: o!.techPackId, bomLines: { some: {} } }, orderBy: { versionNo: "desc" }, select: { id: true } }) : null;
      const { data, notes } = await startCosting(user.orgId, user.org.settings as OrgSettings, { styleNo: o!.styleNo, buyerName: o!.buyer.name, productType: o!.productType, currency: o!.currency }, { auto: true, preset: true, bomVersionId: bomVer?.id });
      data.proposedFob = o!.unitPrice.toString();
      const s = await db.costSheet.create({ data: { orgId: user.orgId, styleNo: o!.styleNo, buyerName: o!.buyer.name, productType: o!.productType, currency: o!.currency, orderId: id,
        versions: { create: { versionNo: 1, label: "Original", data: json(data), result: json(computeCost(data, o!.currency)), userName: user.name } } } });
      await audit(user, "costing.create", "CostSheet", s.id, undefined, { styleNo: o!.styleNo, from: "dashboard" });
      redirect(`/costing/${s.id}?notice=${encodeURIComponent(`Costing started from the order. ${notes.join(" ")} Fill in what is missing; nothing is assumed.`)}`);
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

export async function saveProduction(form: FormData) {
  const user = await requireUser("edit");
  const orderId = str(form, "orderId", 40), path = `/production?orderId=${encodeURIComponent(orderId)}`;
  let note = "";
  await guard(path, async () => {
    const o = await db.order.findFirst({ where: { id: orderId, orgId: user.orgId }, include: { production: true } }); need(o, "Order not found.");
    need(!["CANCELLED", "CLOSED"].includes(o!.status), "This order is closed.");
    const date = parseDate(str(form, "date"), "Date"); need(date, "Pick the date.");
    need(date! <= today() && date! >= o!.orderDate, "The date must be between the order date and today.");
    const n = Object.fromEntries([...STAGES, "rejected" as const].map((k) => {
      const raw = str(form, k, 12) || "0"; need(/^\d{1,7}$/.test(raw), "Quantities must be whole numbers."); return [k, Number(raw)];
    })) as Record<(typeof STAGES)[number] | "rejected", number>;
    need(Object.values(n).some((v) => v > 0), "Enter at least one quantity.");
    // Factories cut a little over the order; far beyond that is almost always a typing mistake.
    for (const k of STAGES) need(o!.production.reduce((a, p) => a + p[k], 0) + n[k] <= Math.ceil(o!.quantity * 1.15), `Total ${k} would pass the order quantity by more than 15%. Check the figure.`);
    need(user.role !== "GUEST" || (await db.productionEntry.count({ where: { orgId: user.orgId } })) < 2000, "The guest space is full.");
    const x = await db.productionEntry.create({ data: { orgId: user.orgId, orderId, date: date!, line: str(form, "line", 40), userName: user.name, ...n } });
    await audit(user, "production.add", "order", orderId, undefined, { id: x.id, date: iso(date), ...n });
    const r = await automateOrder(user, orderId);
    note = `Production saved.${describe(r) ? ` Automatically: ${describe(r)}.` : ""}`;
  });
  back(path, note, "notice");
}

export async function deleteProduction(form: FormData) {
  const user = await requireUser("edit");
  const id = str(form, "id", 40), orderId = str(form, "orderId", 40), path = `/production?orderId=${encodeURIComponent(orderId)}`;
  await guard(path, async () => {
    const x = await db.productionEntry.findFirst({ where: { id, orderId, orgId: user.orgId } }); need(x, "Entry not found.");
    await db.productionEntry.delete({ where: { id } });
    await audit(user, "production.delete", "order", orderId, x);
  });
  back(path, "Entry removed. TNA steps already ticked stay as they are; reopen them in the calendar if needed.", "notice");
}

export async function saveInspection(form: FormData) {
  const user = await requireUser("edit");
  const orderId = str(form, "orderId", 40), path = `/inspections?orderId=${encodeURIComponent(orderId)}`;
  let note = "";
  await guard(path, async () => {
    const o = await db.order.findFirst({ where: { id: orderId, orgId: user.orgId } }); need(o, "Order not found.");
    const date = parseDate(str(form, "date"), "Date"); need(date && date <= today(), "Pick a date that is not in the future.");
    const stage = str(form, "stage", 12); need((INSPECTION as readonly string[]).includes(stage), "Choose the inspection stage.");
    const majorAql = str(form, "majorAql", 4) as (typeof MAJOR_AQL)[number]; need(MAJOR_AQL.includes(majorAql), "Choose the AQL.");
    const int = (k: string, label: string, blank?: number) => { const raw = str(form, k, 12); if (!raw && blank != null) return blank; need(/^\d{1,7}$/.test(raw), `${label} must be a whole number.`); return Number(raw); };
    const lotSize = int("lotSize", "Lot size"); need(lotSize > 0, "Enter the lot size.");
    let p = plan(lotSize, majorAql);
    if (!p) {
      p = { sampleSize: int("sampleSize", "Sample size"), majorAccept: int("majorAccept", "Major accept number"), minorAccept: int("minorAccept", "Minor accept number") };
      need(p.sampleSize > 0 && p.sampleSize <= lotSize, "The sample size must be between 1 and the lot size.");
    }
    const found = { critical: int("critical", "Critical defects", 0), major: int("major", "Major defects", 0), minor: int("minor", "Minor defects", 0) };
    need(user.role !== "GUEST" || (await db.inspection.count({ where: { orgId: user.orgId } })) < 1000, "The guest space is full.");
    const result = judge({ ...found, ...p });
    const x = await db.inspection.create({ data: { orgId: user.orgId, orderId, date: date!, stage, lotSize, majorAql, ...p, ...found, result, inspector: str(form, "inspector", 80), comments: str(form, "comments", 1000), userName: user.name } });
    await audit(user, "inspection.add", "order", orderId, undefined, x);
    const r = await automateOrder(user, orderId);
    note = `Result: ${result}. Sample ${p.sampleSize} pcs, accept up to ${p.majorAccept} major and ${p.minorAccept} minor.${describe(r) ? ` Automatically: ${describe(r)}.` : ""}`;
  });
  back(path, note, "notice");
}

export async function deleteInspection(form: FormData) {
  const user = await requireUser("edit");
  const id = str(form, "id", 40), orderId = str(form, "orderId", 40), path = `/inspections?orderId=${encodeURIComponent(orderId)}`;
  await guard(path, async () => {
    const x = await db.inspection.findFirst({ where: { id, orderId, orgId: user.orgId } }); need(x, "Inspection not found.");
    await db.inspection.delete({ where: { id } });
    await audit(user, "inspection.delete", "order", orderId, x);
  });
  back(path, "Inspection removed.", "notice");
}

/** Puts a saved calculator result into a costing as a new draft version. Approved versions are never edited. */
export async function applyCalculation(form: FormData) {
  const user = await requireUser("edit");
  const calcId = str(form, "calcId", 40), sheetId = str(form, "sheetId", 40), kind = str(form, "kind", 8) === "trims" ? "trims" : "fabrics", back_ = `/consumption/${str(form, "calculator", 40)}`;
  let go = "";
  await guard(back_, async () => {
    const calc = await db.calculation.findFirst({ where: { id: calcId, orgId: user.orgId } }); need(calc, "Calculation not found.");
    const use = consumptionOf((calc!.result as { results: { label: string; value: string }[] }).results ?? []); need(use, "This calculation has no per-piece or per-dozen consumption to use.");
    const sheet = await db.costSheet.findFirst({ where: { id: sheetId, orgId: user.orgId }, include: { versions: { orderBy: { versionNo: "desc" }, take: 1 } } }); need(sheet && sheet.versions[0], "Choose a costing sheet.");
    const data = sanitizeCost(sheet!.versions[0].data, sheet!.currency), name = calc!.title.trim().slice(0, 80) || "Consumption";
    const lines = data[kind] as { name: string; consumption: string; basis: string; unit: string; wastagePct: string }[];
    const same = lines.find((l) => l.name.trim().toLowerCase() === name.toLowerCase());
    const patch = { consumption: use!.consumption, basis: use!.basis, unit: use!.unit, wastagePct: "0" };
    if (same) Object.assign(same, patch); else (data[kind] as unknown[]).push(kind === "fabrics" ? { ...blankFabric(), name, currency: sheet!.currency, ...patch } : { name, price: "", currency: sheet!.currency, ...patch });
    const last = await db.costVersion.aggregate({ where: { sheetId }, _max: { versionNo: true } });
    const v = await db.costVersion.create({ data: { sheetId, versionNo: (last._max.versionNo ?? 0) + 1, label: "Revised", data: json(data), result: json(computeCost(data, sheet!.currency)), userName: user.name } });
    await audit(user, "costing.version", "CostSheet", sheetId, undefined, { versionNo: v.versionNo, from: `calculation ${calc!.title}` });
    go = `/costing/${sheetId}?v=${v.versionNo}&notice=${encodeURIComponent(`${same ? "Updated" : "Added"} "${name}": ${use!.consumption} ${use!.unit} per ${use!.basis === "DOZEN" ? "dozen" : "piece"}, wastage 0% because the calculator already includes it. Add the price.`)}`;
  });
  redirect(go);
}

/** Adds the lines of a spreadsheet to a costing as a new draft version. A line with the same name replaces the old one; nothing is deleted. */
export async function importCostLines(form: FormData) {
  const user = await requireUser("edit");
  const sheetId = str(form, "sheetId", 40), back_ = `/costing/${sheetId}`;
  let go = "";
  await guard(back_, async () => {
    const file = form.get("file"); need(file instanceof File && file.size, "Choose a file.");
    const f = file as File; need(f.size <= 524288, "The file must be 512 KB or smaller.");
    await guestUpload(user, 0);
    const sheet = await db.costSheet.findFirst({ where: { id: sheetId, orgId: user.orgId }, include: { versions: { orderBy: { versionNo: "desc" }, take: 1 } } }); need(sheet && sheet.versions[0], "Costing not found.");
    const rows = (await readSheets(f.name, new Uint8Array(await f.arrayBuffer())))[0].rows.slice(0, 301).map((r) => r.slice(0, 8));
    const p = parseCostRows(rows, sheet!.currency);
    need(!p.errors.length, p.errors.slice(0, 5).join(" ")); need(p.count, "No costing rows found.");
    const data = sanitizeCost(sheet!.versions[0].data, sheet!.currency);
    for (const k of ["fabrics", "trims", "cm", "embellishment", "commercial"] as const) {
      const cur = data[k] as { name: string }[];
      for (const l of p.lines[k] as { name: string }[]) { const i = cur.findIndex((x) => x.name.trim().toLowerCase() === l.name.toLowerCase()); if (i >= 0) cur[i] = l; else cur.push(l); }
    }
    const last = await db.costVersion.aggregate({ where: { sheetId }, _max: { versionNo: true } });
    const v = await db.costVersion.create({ data: { sheetId, versionNo: (last._max.versionNo ?? 0) + 1, label: "Imported", data: json(data), result: json(computeCost(data, sheet!.currency)), userName: user.name } });
    await audit(user, "costing.version", "CostSheet", sheetId, undefined, { versionNo: v.versionNo, from: `spreadsheet ${f.name}`, lines: p.count });
    go = `/costing/${sheetId}?v=${v.versionNo}&notice=${encodeURIComponent(`Imported ${p.count} lines as a new draft version. Check the numbers before approving.`)}`;
  });
  redirect(go);
}
