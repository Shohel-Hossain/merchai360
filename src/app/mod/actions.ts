"use server";
import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { createHash, randomUUID } from "node:crypto";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { requireUser, type CurrentUser } from "@/lib/auth";
import { back, guard, message, str } from "@/lib/action";
import { RESOURCES } from "@/lib/resources";
import { parseRecord, table } from "@/lib/records";
import { parseBreakdown } from "@/lib/order";
import { addDays, diffDays, parseDate, today, iso } from "@/lib/dates";
import { can } from "@/lib/permissions";
import { computeCost, sanitizeCost, blankCost } from "@/lib/costing";
import { calculate, type Entry } from "@/lib/calculators";
import { dependents, generate, parseTemplate, STANDARD_TNA, type TemplateRow } from "@/lib/tna";
import { detectType, maxUploadBytes, safeName } from "@/lib/files";
import { askAi, type Msg } from "@/lib/ai/text";
import { guestUpload } from "@/lib/guest-limits";
import { REOPENED } from "@/lib/tna-facts";
import { startCosting } from "@/lib/costing-start";
import { automateOrder, catchUp, describe, type Outcome } from "@/lib/automation";
import { RULES } from "@/lib/rules";
import { control } from "@/lib/control";
import { loadControl } from "@/lib/control-load";
import { EMAIL_ACTIONS, type EmailAction } from "@/lib/emails";
import { readSheets } from "@/lib/sheet-file";
import { clean, type Sheet } from "@/lib/sheets";
import { buildContext } from "@/lib/context";
import type { OrgSettings } from "@/lib/fx";
import type { Prisma } from "@/generated/prisma/client";

const json = (v: unknown) => JSON.parse(JSON.stringify(v)) as Prisma.InputJsonValue;
const need = (ok: unknown, msg: string) => { if (!ok) throw new Error(msg); };
const dup = (e: unknown, msg: string): never => { if ((e as { code?: string })?.code === "P2002") throw new Error(msg); throw e; };

/* ---------- generic records ---------- */
export async function saveRecord(form: FormData) {
  const user = await requireUser("edit");
  const key = str(form, "resource", 20), id = str(form, "id", 40), r = RESOURCES[key];
  if (!r) redirect("/dashboard");
  let saved = id;
  await guard(`/${key}/${id || "new"}`, async () => {
    const data = await parseRecord(r, form, user.orgId);
    if (r.model === "order") {
      Object.assign(data, parseBreakdown(str(form, "breakdown", 100000)));
      need((data.quantity as number) > 0, "Enter at least one quantity in the color and size breakdown.");
      for (const k of ["deliveryDate", "shipmentDate"]) need(!data[k] || (data[k] as Date) >= (data.orderDate as Date), "Delivery and shipment dates cannot be before the order date.");
    }
    if (r.model === "letterOfCredit") need((data.expiryDate as Date) >= (data.latestShipment as Date), "The expiry date cannot be before the latest shipment date.");
    if (r.model === "booking") need(!data.price === !data.currency, "Enter both price and currency, or neither.");
    const t = table(r.model);
    try {
      if (!id) {
        const x = await t.create({ data: { ...data, orgId: user.orgId } });
        saved = x.id;
        await audit(user, `${r.model}.create`, r.model, x.id, undefined, data);
        return;
      }
      const old = await t.findFirst({ where: { id, orgId: user.orgId } });
      need(old, "Record not found.");
      if (r.model === "order") {
        await db.$transaction(async (tx) => {
          const u = await tx.order.updateMany({ where: { id, orgId: user.orgId, revision: Number(str(form, "revision")) }, data: { ...(data as Prisma.OrderUncheckedUpdateManyInput), revision: { increment: 1 } } });
          need(u.count, "Someone else changed this order. Reload and try again.");
          await tx.orderRevision.create({ data: { orgId: user.orgId, orderId: id, revision: old.revision, snapshot: json(old), userName: user.name } });
          await audit(user, "order.update", "order", id, old, data, tx);
        });
      } else { await t.update({ where: { id }, data }); await audit(user, `${r.model}.update`, r.model, id, old, data); }
    } catch (e) { dup(e, `A ${r.one} with this ${r.titleField === "internalNo" ? "internal order number" : r.titleField === "lcNo" ? "LC number" : "name"} already exists.`); }
  });
  // Follow-on automation never undoes a successful save.
  let note = "Saved.";
  try {
    const orderId = r.model === "order" ? saved : r.model === "sample" || r.model === "booking" ? (await table(r.model).findFirst({ where: { id: saved, orgId: user.orgId } }))?.orderId : null;
    if (orderId) note += automationNote(await automateOrder(user, orderId));
  } catch (e) { console.error(e); }
  back(`/${key}/${saved}`, note, "notice");
}

const automationNote = (r: Outcome) => (describe(r) ? ` Automatically: ${describe(r)}.` : "");

/** A draft summary of the dashboard flags. It reads records and changes nothing. */
export async function dailyBrief(lang: "en" | "bn", buyerId: string, ownerId: string): Promise<{ text?: string; error?: string }> {
  try {
    const user = await requireUser("edit");
    const c = control(await loadControl(user.orgId, user.id, { buyerId: buyerId.slice(0, 40), ownerId: ownerId.slice(0, 40) }), today());
    const data = JSON.stringify({ date: iso(today()), totals: c.kpi,
      orders: c.orders.slice(0, 25).map((h) => ({ order: h.order.internalNo, buyer: h.order.buyer.name, style: h.order.styleNo, quantity: h.order.quantity, daysToShip: h.daysLeft, health: h.light, reasons: h.reasons, nextStep: h.next })),
      actions: c.actions.slice(0, 40).map((a) => ({ priority: a.level, area: a.area, ref: a.ref, what: a.text, date: iso(a.due) })) });
    const language = lang === "bn" ? "Write in Bangla, keeping garments terms, order numbers and figures in English." : "Write in plain English.";
    return { text: await askAi(user, "briefing", `You are a senior garments merchandising manager briefing your team this morning. Using only the data given: 1) the three most urgent risks and why, 2) what to do today, in order, 3) what to chase with buyers and suppliers, 4) one line on the week ahead. Be short and specific. ${language}`, [{ role: "user", content: `<data>\n${data.slice(0, 30000)}\n</data>` }]) };
  } catch (e) { console.error(e); return { error: message(e) }; }
}

export async function deleteRecord(form: FormData) {
  const user = await requireUser("approve");
  const key = str(form, "resource", 20), id = str(form, "id", 40), r = RESOURCES[key];
  if (!r) redirect("/dashboard");
  await guard(`/${key}/${id}`, async () => {
    need(form.get("sure") === "on", "Tick the confirmation box to delete.");
    const old = await table(r.model).findFirst({ where: { id, orgId: user.orgId } });
    need(old, "Record not found.");
    try { await table(r.model).delete({ where: { id } }); } catch (e) { if ((e as { code?: string }).code === "P2003") throw new Error("This record is used by other records and cannot be deleted."); throw e; }
    if (r.model === "order") await db.costSheet.updateMany({ where: { orgId: user.orgId, orderId: id }, data: { orderId: null } });
    await audit(user, `${r.model}.delete`, r.model, id, old);
  });
  redirect(`/${key}`);
}

export async function duplicateOrder(form: FormData) {
  const user = await requireUser("edit");
  const id = str(form, "id", 40); let next = "";
  await guard(`/orders/${id}`, async () => {
    const o = await db.order.findFirst({ where: { id, orgId: user.orgId } });
    need(o, "Order not found.");
    const internalNo = str(form, "internalNo", 100); need(internalNo, "Enter a new internal order number.");
    const { id: _i, createdAt: _c, revision: _r, shippedDate: _s, ...rest } = o!;
    try { next = (await db.order.create({ data: { ...rest, internalNo, buyerPo: `${o!.buyerPo} (copy)`, status: "NEW", breakdown: json(o!.breakdown) } })).id; } catch (e) { dup(e, "That internal order number is already used."); }
    await audit(user, "order.duplicate", "order", next, undefined, { from: id });
  });
  try { await automateOrder(user, next); } catch (e) { console.error(e); }
  redirect(`/orders/${next}?notice=${encodeURIComponent("Order duplicated. Update the PO number and dates.")}`);
}

/* ---------- TNA ---------- */
export async function saveTemplate(form: FormData) {
  const user = await requireUser("edit");
  const id = str(form, "id", 40);
  await guard("/tna/templates", async () => {
    const name = str(form, "name", 120); need(name, "Give the template a name.");
    const activities = json(parseTemplate(str(form, "activities", 20000)));
    const buyerId = str(form, "buyerId", 40) || null;
    if (buyerId) need(await db.buyer.findFirst({ where: { id: buyerId, orgId: user.orgId } }), "Buyer not found.");
    if (id) { const r = await db.tnaTemplate.updateMany({ where: { id, orgId: user.orgId }, data: { name, buyerId, activities } }); need(r.count, "Template not found."); }
    else await db.tnaTemplate.create({ data: { orgId: user.orgId, name, buyerId, activities } });
    await audit(user, "tna.template", "TnaTemplate", id || name, undefined, { name });
  });
}

export async function generateTna(form: FormData) {
  const user = await requireUser("edit");
  const orderId = str(form, "orderId", 40), path = `/tna/${orderId}`;
  await guard(path, async () => {
    const o = await db.order.findFirst({ where: { id: orderId, orgId: user.orgId }, include: { tna: true } });
    need(o, "Order not found.");
    if (o!.tna.length) need(form.get("sure") === "on", "Tick the box to replace the existing calendar.");
    const tid = str(form, "templateId", 40);
    const t = tid ? await db.tnaTemplate.findFirst({ where: { id: tid, orgId: user.orgId } }) : null;
    if (tid) need(t, "Template not found.");
    const rows = (t ? t.activities : STANDARD_TNA) as unknown as TemplateRow[];
    await db.$transaction([
      db.tnaActivity.deleteMany({ where: { orderId } }),
      db.tnaActivity.createMany({ data: generate(rows, o!.shipmentDate).map((a) => ({ ...a, orgId: user.orgId, orderId, ownerId: o!.merchandiserId })) }),
    ]);
    await audit(user, "tna.generate", "order", orderId, o!.tna.length ? o!.tna : undefined, { template: t?.name ?? "Standard", shipment: iso(o!.shipmentDate) });
    await automateOrder(user, orderId);
  });
}

export async function saveActivity(form: FormData) {
  const user = await requireUser("edit");
  const orderId = str(form, "orderId", 40);
  await guard(`/tna/${orderId}`, async () => {
    const all = await db.tnaActivity.findMany({ where: { orderId, orgId: user.orgId } });
    const a = all.find((x) => x.id === str(form, "id", 40)); need(a, "Activity not found.");
    const planned = parseDate(str(form, "planned"), "Planned date"); need(planned, "Planned date is required.");
    const status = str(form, "status", 12) as "PENDING" | "IN_PROGRESS" | "DONE"; need(["PENDING", "IN_PROGRESS", "DONE"].includes(status), "Invalid status.");
    let actual = parseDate(str(form, "actual"), "Actual date");
    if (status === "DONE") {
      const up = all.find((x) => x.seq === a!.dependsOn);
      need(!up || up.status === "DONE", `Complete "${up?.name}" first: this activity depends on it.`);
      actual ??= today(); need(actual <= today(), "Actual date cannot be in the future.");
    } else actual = null;
    if (a!.status === "DONE" && status !== "DONE") need(!all.some((x) => x.dependsOn === a!.seq && x.status === "DONE"), "Reopen the dependent activities first.");
    const ownerId = str(form, "ownerId", 40) || null;
    if (ownerId) need(await db.user.findFirst({ where: { id: ownerId, orgId: user.orgId } }), "Person not found.");
    const delta = diffDays(planned!, a!.planned);
    let notes = str(form, "notes", 500);
    if (a!.status === "DONE" && status !== "DONE" && !notes.includes(REOPENED)) notes = [REOPENED, notes].filter(Boolean).join(". ").slice(0, 500);
    if (status === "DONE") notes = notes.replace(new RegExp(`${REOPENED}(\\. )?`), "");
    await db.tnaActivity.update({ where: { id: a!.id }, data: { planned: planned!, actual, status, ownerId, notes } });
    if (delta && form.get("shift") === "on") for (const d of all.filter((x) => dependents(a!.seq, all).includes(x.seq) && x.status !== "DONE")) await db.tnaActivity.update({ where: { id: d.id }, data: { planned: addDays(d.planned, delta) } });
    await audit(user, "tna.update", "order", orderId, a, { name: a!.name, planned: iso(planned), actual: iso(actual), status, shiftedBy: form.get("shift") === "on" ? delta : 0 });
    // Finishing a step may release later steps that records already prove.
    if (status === "DONE" && a!.status !== "DONE") await automateOrder(user, orderId);
  });
}

/* ---------- costing ---------- */
export async function createSheet(form: FormData) {
  const user = await requireUser("edit"); let id = "", note = "";
  await guard("/costing", async () => {
    const styleNo = str(form, "styleNo", 80), currency = str(form, "currency", 3).toUpperCase(), productType = str(form, "productType", 10) as "KNIT";
    need(styleNo, "Style number is required."); need(/^[A-Z]{3}$/.test(currency), "Use a 3-letter currency code."); need(["KNIT", "WOVEN", "SWEATER"].includes(productType), "Choose a product type.");
    const orderId = str(form, "orderId", 40) || null, bomVersion = str(form, "bomVersion", 40);
    if (orderId) need(await db.order.findFirst({ where: { id: orderId, orgId: user.orgId } }), "Order not found.");
    const buyerName = str(form, "buyerName", 120), copyFrom = str(form, "copyFrom", 40);
    const { data, notes } = await startCosting(user.orgId, user.org.settings as OrgSettings, { styleNo, buyerName, productType, currency }, { copyFrom, auto: false, preset: str(form, "preset") === "on", bomVersionId: bomVersion || null });
    note = notes.join(" ");
    const s = await db.costSheet.create({ data: { orgId: user.orgId, styleNo, buyerName: str(form, "buyerName", 120), productType, currency, orderId,
      versions: { create: { versionNo: 1, label: "Original", data: json(data), result: json(computeCost(data, currency)), userName: user.name } } } });
    id = s.id; await audit(user, "costing.create", "CostSheet", s.id, undefined, { styleNo });
  });
  redirect(`/costing/${id}${note ? `?notice=${encodeURIComponent(note)}` : ""}`);
}

/** Every save creates a new immutable version, so earlier calculations stay reproducible. */
export async function saveCostVersion(sheetId: string, label: string, payload: string, asPreset: boolean): Promise<{ error?: string; versionNo?: number }> {
  try {
    const user = await requireUser("edit");
    const s = await db.costSheet.findFirst({ where: { id: sheetId, orgId: user.orgId } }); need(s, "Costing sheet not found.");
    need(payload.length < 200_000, "The costing is too large.");
    const data = sanitizeCost(JSON.parse(payload), s!.currency), result = computeCost(data, s!.currency);
    if (asPreset) {
      need(can(user.role, "approve"), "Only a manager can set the factory preset.");
      await db.organization.update({ where: { id: user.orgId }, data: { settings: json({ ...(user.org.settings as object), costPreset: data }) } });
      await audit(user, "costing.preset", "Organization", user.orgId, undefined, data); return {};
    }
    const last = await db.costVersion.aggregate({ where: { sheetId }, _max: { versionNo: true } });
    const v = await db.costVersion.create({ data: { sheetId, versionNo: (last._max.versionNo ?? 0) + 1, label: ["Original", "Revised", "Final"].includes(label) ? label : "Revised", data: json(data), result: json(result), userName: user.name } });
    await audit(user, "costing.version", "CostSheet", sheetId, undefined, { versionNo: v.versionNo, fob: result.targetFob });
    revalidatePath("/", "layout");
    return { versionNo: v.versionNo };
  } catch (e) { console.error(e); return { error: message(e) }; }
}

export async function costStatus(form: FormData) {
  const user = await requireUser("edit");
  const id = str(form, "id", 40), sheetId = str(form, "sheetId", 40), action = str(form, "action", 10);
  await guard(`/costing/${sheetId}`, async () => {
    const v = await db.costVersion.findFirst({ where: { id, sheetId, sheet: { orgId: user.orgId } } }); need(v, "Version not found.");
    const next = action === "submit" ? "SUBMITTED" : action === "approve" ? "APPROVED" : "REJECTED";
    if (next === "SUBMITTED") need(v!.status === "DRAFT" || v!.status === "REJECTED", "Only a draft can be submitted.");
    else { need(can(user.role, "approve"), "Only a manager can approve or reject."); need(v!.status === "SUBMITTED", "Only a submitted version can be decided."); }
    if (next !== "REJECTED") need((v!.result as { fixedCost: string | null }).fixedCost, "This costing has missing inputs and cannot be submitted or approved.");
    await db.costVersion.update({ where: { id }, data: { status: next, approvedBy: next === "APPROVED" ? user.name : null } });
    await audit(user, `costing.${action}`, "CostSheet", sheetId, { status: v!.status }, { versionNo: v!.versionNo, status: next });
    // A manager's approval releases the requisitions that depend on it.
    if (next === "APPROVED") try { await catchUp(user, 25, true); } catch (e) { console.error(e); }
  });
}

/* ---------- consumption ---------- */
export async function saveCalculation(id: string, title: string, entry: Entry): Promise<{ error?: string; id?: string }> {
  try {
    const user = await requireUser("edit");
    const result = calculate(id, entry);
    const c = await db.calculation.create({ data: { orgId: user.orgId, calculator: id, title: title.trim().slice(0, 150) || "Untitled", inputs: json(entry), result: json(result), userName: user.name } });
    revalidatePath(`/consumption/${id}`);
    return { id: c.id };
  } catch (e) { console.error(e); return { error: message(e) }; }
}

/* ---------- documents ---------- */
const DOC_TYPES: Record<string, string> = { csv: "text/csv", txt: "text/plain" };
export async function uploadDocument(form: FormData) {
  const user = await requireUser("upload");
  const group = str(form, "groupKey", 60);
  await guard("/documents", async () => {
    const file = form.get("file"); need(file instanceof File && file.size, "Choose a file.");
    const f = file as File; need(f.size <= maxUploadBytes(), `The file is larger than ${maxUploadBytes() / 1048576} MB.`);
    await guestUpload(user, f.size);
    const bytes = new Uint8Array(await f.arrayBuffer()), ext = f.name.toLowerCase().split(".").pop()!;
    const mimeType = DOC_TYPES[ext] ?? detectType(f.name, bytes);
    const prev = group ? await db.document.findFirst({ where: { orgId: user.orgId, groupKey: group }, orderBy: { versionNo: "desc" }, omit: { fileData: true } }) : null;
    if (group) need(prev && (!prev.restricted || can(user.role, "approve")), "Document not found.");
    const orderId = prev ? prev.orderId : str(form, "orderId", 40) || null, buyerId = prev ? prev.buyerId : str(form, "buyerId", 40) || null;
    if (orderId) need(await db.order.findFirst({ where: { id: orderId, orgId: user.orgId } }), "Order not found.");
    if (buyerId) need(await db.buyer.findFirst({ where: { id: buyerId, orgId: user.orgId } }), "Buyer not found.");
    const d = await db.document.create({ data: { orgId: user.orgId, groupKey: prev?.groupKey ?? randomUUID(), versionNo: (prev?.versionNo ?? 0) + 1,
      title: prev?.title ?? (str(form, "title", 200) || safeName(f.name)), category: prev?.category ?? (str(form, "category", 60) || "Other"), tags: prev?.tags ?? str(form, "tags", 300),
      restricted: prev?.restricted ?? (form.get("restricted") === "on" && can(user.role, "approve")), orderId, buyerId, fileName: safeName(f.name), mimeType, fileSize: f.size, fileData: bytes, userName: user.name } });
    await audit(user, "document.upload", orderId ? "order" : "Document", orderId ?? d.id, undefined, { title: d.title, version: d.versionNo });
  });
}

/* ---------- email & reminders ---------- */
export async function emailAi(action: string, text: string, instructions: string): Promise<{ text?: string; error?: string }> {
  try {
    const user = await requireUser("edit");
    need(action in EMAIL_ACTIONS, "Unknown action."); need(text.trim() || instructions.trim(), "Write something first.");
    return { text: await askAi(user, `email:${action}`, EMAIL_ACTIONS[action as EmailAction], [{ role: "user", content: `Instructions: ${instructions.slice(0, 3000) || "(none)"}\n\n<data>\n${text.slice(0, 40000)}\n</data>` }]) };
  } catch (e) { return { error: message(e) }; }
}
export async function saveEmail(d: { id: string; subject: string; body: string; to: string; template: string }): Promise<{ id?: string; error?: string }> {
  try {
    const user = await requireUser("edit");
    need(d.subject.trim() || d.body.trim(), "The draft is empty.");
    const data = { subject: d.subject.slice(0, 300), body: d.body.slice(0, 40000), to: d.to.slice(0, 500), template: d.template.slice(0, 40), userName: user.name };
    let id = d.id;
    if (id) { const r = await db.emailDraft.updateMany({ where: { id, orgId: user.orgId }, data }); need(r.count, "Draft not found."); }
    else id = (await db.emailDraft.create({ data: { ...data, orgId: user.orgId } })).id;
    revalidatePath("/email");
    return { id };
  } catch (e) { return { error: message(e) }; }
}
export async function saveReminder(form: FormData) {
  const user = await requireUser();
  const path = str(form, "path", 100) || "/notifications";
  await guard(path.startsWith("/") && !path.startsWith("//") ? path : "/notifications", async () => {
    const id = str(form, "id", 40);
    if (id) { await db.reminder.updateMany({ where: { id, orgId: user.orgId, userId: user.id }, data: { done: true } }); return; }
    const title = str(form, "title", 200), due = parseDate(str(form, "due"), "Due date"); need(title && due, "Enter a title and a date.");
    await db.reminder.create({ data: { orgId: user.orgId, userId: user.id, title, due: due!, link: "" } });
  });
}

/* ---------- copilot ---------- */
export async function sendChat(form: FormData) {
  const user = await requireUser("edit");
  const id = str(form, "id", 40); let target = id;
  await guard(id ? `/copilot/${id}` : "/copilot", async () => {
    const text = str(form, "text", 8000); need(text, "Type a message.");
    const c = id ? await db.conversation.findFirst({ where: { id, orgId: user.orgId, userId: user.id } }) : null;
    if (id) need(c, "Conversation not found.");
    const context = c ? c.context : str(form, "context", 60);
    const history = ((c?.messages ?? []) as unknown as Msg[]);
    const data = await buildContext(context, user.orgId);
    const answer = await askAi(user, "copilot", `You are the Merchandising AI 360 copilot. Use garments merchandising terminology. For arithmetic, show the formula and inputs, and point the user to the Costing or Consumption screens for official calculations. Today is ${iso(today())}. Answer in the language the user writes in; emails to buyers in English.\n\n<data>\n${data || "No record selected."}\n</data>`, [...history.slice(-20), { role: "user", content: text }]);
    const messages = json([...history, { role: "user", content: text }, { role: "assistant", content: answer }]);
    if (c) await db.conversation.update({ where: { id }, data: { messages } });
    else target = (await db.conversation.create({ data: { orgId: user.orgId, userId: user.id, title: text.slice(0, 80), context, messages } })).id;
  });
  redirect(`/copilot/${target}`);
}

/* ---------- excel ---------- */
export async function uploadWorkbook(form: FormData) {
  const user = await requireUser("upload"); let id = "";
  await guard("/excel", async () => {
    const file = form.get("file"); need(file instanceof File && file.size, "Choose a file.");
    const f = file as File; need(f.size <= Math.min(maxUploadBytes(), 5 * 1048576), "Spreadsheets are limited to 5 MB.");
    await guestUpload(user, f.size, true);
    const sheets = await readSheets(f.name, new Uint8Array(await f.arrayBuffer()));
    id = (await db.workbook.create({ data: { orgId: user.orgId, name: safeName(f.name), sheets: json(sheets), userName: user.name } })).id;
  });
  redirect(`/excel/${id}`);
}
export async function cleanWorkbook(form: FormData) {
  const user = await requireUser("edit");
  const id = str(form, "id", 40); let next = "", report = "";
  await guard(`/excel/${id}`, async () => {
    const w = await db.workbook.findFirst({ where: { id, orgId: user.orgId } }); need(w, "Workbook not found.");
    const results = (w!.sheets as unknown as Sheet[]).map(clean);
    report = results.map((r) => `${r.sheet.name}: ${r.report.join(", ")}`).join(". ");
    next = (await db.workbook.create({ data: { orgId: user.orgId, name: `Cleaned ${w!.name}`.slice(0, 120), sheets: json(results.map((r) => r.sheet)), userName: user.name } })).id;
  });
  redirect(`/excel/${next}?notice=${encodeURIComponent(report)}`);
}
export async function excelAi(id: string, question: string): Promise<{ text?: string; error?: string }> {
  try {
    const user = await requireUser("edit");
    const w = await db.workbook.findFirst({ where: { id, orgId: user.orgId } }); need(w, "Workbook not found."); need(question.trim(), "Ask a question.");
    const sheets = w!.sheets as unknown as Sheet[];
    const data = sheets.map((s) => `## ${s.name} (${s.rows.length} rows)\n${s.rows.slice(0, 300).map((r, i) => `${i + 1}: ${r.join(" | ")}`).join("\n")}\nFormulas: ${(s.formulas ?? []).slice(0, 80).map((f) => `${f.cell}= ${f.formula}`).join("; ")}`).join("\n\n").slice(0, 120_000);
    return { text: await askAi(user, "excel", "You are an Excel assistant for garments merchandising. Explain every formula you propose and every calculation you make, with cell references. Only the first 300 rows of each sheet are provided: say so if totals could be affected.", [{ role: "user", content: `${question.slice(0, 4000)}\n\n<data>\n${data}\n</data>` }]) };
  } catch (e) { return { error: message(e) }; }
}

/* ---------- settings ---------- */
export async function saveSettings(form: FormData) {
  const user = await requireUser("approve");
  await guard("/settings", async () => {
    const orgName = str(form, "orgName", 120), base = str(form, "base", 3).toUpperCase(); need(orgName, "Organization name is required."); need(/^[A-Z]{3}$/.test(base), "Base currency must be a 3-letter code.");
    const rates: Record<string, string> = {};
    for (const line of str(form, "rates", 5000).split("\n").map((l) => l.trim()).filter(Boolean)) {
      const m = line.match(/^([A-Za-z]{3})\s*[=:]?\s*(\d+(\.\d+)?)$/); need(m && Number(m[2]) > 0, `Rate line "${line}": use "BDT 0.0085" (value of 1 BDT in ${base}).`);
      rates[m![1].toUpperCase()] = m![2];
    }
    const settings = { ...(user.org.settings as object), base, rates, ratesUpdated: iso(today()) };
    await db.organization.update({ where: { id: user.orgId }, data: { name: orgName, settings: json(settings) } });
    await audit(user, "settings.update", "Organization", user.orgId, user.org.settings, settings);
  });
  back("/settings", "Saved.", "notice");
}
export async function saveAutomation(form: FormData) {
  const user = await requireUser("approve"); let note = "Saved.";
  await guard("/settings", async () => {
    const automation = Object.fromEntries(RULES.map(([k]) => [k, form.get(k) === "on"]));
    await db.organization.update({ where: { id: user.orgId }, data: { settings: json({ ...(user.org.settings as object), automation }) } });
    await audit(user, "settings.automation", "Organization", user.orgId, undefined, automation);
    const r = await catchUp(user, 25, true); if (describe(r)) note += ` Automatically: ${describe(r)}.`;
  });
  back("/settings", note, "notice");
}
export async function changePassword(form: FormData) {
  const user: CurrentUser = await requireUser();
  if (user.role === "GUEST") back("/settings", "The guest account has no password to change.");
  await guard("/settings", async () => {
    need(await bcrypt.compare(str(form, "current", 72), user.passwordHash), "Current password is incorrect.");
    const next = str(form, "next", 72); need(next.length >= 10, "The new password needs at least 10 characters.");
    await db.user.update({ where: { id: user.id }, data: { passwordHash: await bcrypt.hash(next, 12) } });
    // Sign out every other session.
    const token = (await cookies()).get("merch_session")?.value ?? "";
    await db.session.deleteMany({ where: { userId: user.id, tokenHash: { not: createHash("sha256").update(token).digest("hex") } } });
    await audit(user, "user.password", "User", user.id);
  });
  back("/settings", "Password changed.", "notice");
}

/** An AI draft review of one order from its recorded health, steps, materials and margin. It reads records and changes nothing. */
export async function orderReview(orderId: string, lang: "en" | "bn"): Promise<{ text?: string; error?: string }> {
  try {
    const user = await requireUser("edit");
    const c = control(await loadControl(user.orgId, user.id, {}), today());
    const h = c.orders.find((x) => x.order.id === String(orderId).slice(0, 40));
    if (!h) return { error: "This order is not open or was not found." };
    const data = JSON.stringify({ date: iso(today()), order: h.order.internalNo, buyer: h.order.buyer.name, style: h.order.styleNo, quantity: h.order.quantity, daysToShip: h.daysLeft, health: h.light, reasons: h.reasons, nextStep: h.next, margin: h.margin ?? null, targetMargin: h.targetMargin ?? null,
      actions: c.actions.filter((a) => a.ref === h.order.internalNo).slice(0, 25).map((a) => ({ priority: a.level, area: a.area, what: a.text, date: iso(a.due) })) });
    const language = lang === "bn" ? "Write in Bangla, keeping garments terms, order numbers and figures in English." : "Write in plain English.";
    return { text: await askAi(user, "order-review", `You are a senior garments merchandising manager reviewing one order. Using only the data given: 1) one line on whether the order is safe, 2) the main risks and why, 3) the next three actions in order, 4) what to ask the buyer or suppliers. If a figure is missing, say it is missing; never invent dates, prices or quantities. Be short. ${language}`, [{ role: "user", content: data }]) };
  } catch (e) { console.error(e); return { error: message(e) }; }
}

/** An AI draft recovery plan for a red or amber order. It reads records and changes nothing. */
export async function orderRecovery(orderId: string): Promise<{ text?: string; error?: string }> {
  try {
    const user = await requireUser("edit");
    const c = control(await loadControl(user.orgId, user.id, {}), today());
    const h = c.orders.find((x) => x.order.id === String(orderId).slice(0, 40));
    if (!h) return { error: "This order is not open or was not found." };
    const data = JSON.stringify({ date: iso(today()), order: h.order.internalNo, buyer: h.order.buyer.name, style: h.order.styleNo, quantity: h.order.quantity, daysToShip: h.daysLeft, health: h.light, reasons: h.reasons, nextStep: h.next, tnaDonePct: h.tnaPct, materialInPct: h.materialPct, sewnPct: h.sewnPct,
      openActions: c.actions.filter((a) => a.ref === h.order.internalNo).slice(0, 25).map((a) => ({ priority: a.level, area: a.area, what: a.text, date: iso(a.due) })) });
    return { text: await askAi(user, "order-recovery", "You are a senior garments merchandising manager. This order is at risk of shipping late. Using only the data given: 1) the root cause in one or two lines, 2) up to four recovery options such as partial shipment, overtime, fabric or trims expediting, buyer extension request or air freight, each with what must be true for it to work and the cost or buyer-approval it needs, 3) the one option you would try first and why, 4) what to ask the buyer and suppliers today. Cost figures that are not in the data must be written as 'to be confirmed'. Never invent dates, prices, quantities or buyer commitments. Be short. Write in plain English.", [{ role: "user", content: data }]) };
  } catch (e) { console.error(e); return { error: message(e) }; }
}
