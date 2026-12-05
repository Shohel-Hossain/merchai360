"use server";
import { createHash } from "node:crypto";
import bcrypt from "bcryptjs";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { back, guard, str } from "@/lib/action";
import { after } from "next/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { currentUser, createSession, destroySession, requireUser } from "@/lib/auth";
import { rateLimit } from "@/lib/ratelimit";
import { guestAnalysis, guestUpload } from "@/lib/guest-limits";
import { ensureGuest, guestEnabled } from "@/lib/guest";
import { versionForOrg } from "@/lib/scope";
import { detectType, maxUploadBytes, safeName } from "@/lib/files";
import { refreshRuleIssues, runExtraction } from "@/lib/extraction";
import { aiConfigured } from "@/lib/ai/provider";
import { parseAmount } from "@/lib/bom";
import { FIELD_KEYS, fieldDef } from "@/lib/catalog";
import { norm } from "@/lib/analysis";
import { can } from "@/lib/permissions";
import type { BomCategory, BomLine, ItemKind } from "@/generated/prisma/client";

// Compared against when the email is unknown, so response time does not reveal which accounts exist.
const DUMMY_HASH = "$2b$12$jRpSTt5pxwe/dHPSWqVnju.ary5O.TYMfuRhByTi/huRIsaJQ/UFO";

export async function login(form: FormData) {
  const email = str(form, "email", 200).toLowerCase();
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0] ?? "local";
  if (!(await rateLimit(`login:${email}:${ip}`, 8, 900))) back("/login", "Too many attempts. Try again in 15 minutes.");
  const user = await db.user.findUnique({ where: { email } });
  const ok = await bcrypt.compare(str(form, "password", 200), user?.passwordHash ?? DUMMY_HASH);
  if (!user || !ok || !user.active) back("/login", "Email or password is incorrect.");
  await createSession(user!.id);
  redirect("/dashboard");
}
export async function enterAsGuest() {
  if (!guestEnabled()) back("/login", "Guest access is closed. Sign in with an account.");
  // Someone already signed in keeps their own account instead of being switched to the guest one.
  if (await currentUser()) redirect("/dashboard");
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0] ?? "local";
  if (!(await rateLimit(`guest:${ip}`, 30, 900))) back("/login", "Too many attempts. Try again in 15 minutes.");
  await createSession((await ensureGuest()).id);
  redirect("/dashboard");
}
export async function logout() { await destroySession(); redirect("/login"); }

function startExtraction(versionId: string, orgId: string, userId: string) {
  after(() => runExtraction(versionId, orgId, userId));
}

export async function uploadTechPack(form: FormData) {
  const user = await requireUser("upload");
  const existing = str(form, "techPackId", 40);
  const path = existing ? `/upload?techPack=${existing}` : "/upload";
  let id = "";
  await guard(path, async () => {
    const file = form.get("file");
    if (!(file instanceof File) || !file.size) throw new Error("Choose a file to upload.");
    if (file.size > maxUploadBytes()) throw new Error(`The file is larger than ${maxUploadBytes() / 1048576} MB.`);
    const bytes = new Uint8Array(await file.arrayBuffer());
    const mimeType = detectType(file.name, bytes);
    const analyze = form.get("analyze") === "on" && aiConfigured();
    await guestUpload(user, file.size);
    if (analyze) await guestAnalysis(user);
    if (analyze && !(await rateLimit(`extract:${user.orgId}`, 20, 3600))) throw new Error("Hourly analysis limit reached. Try again later.");
    let pack = existing ? await db.techPack.findFirst({ where: { id: existing, orgId: user.orgId } }) : null;
    if (existing && !pack) throw new Error("Tech pack not found.");
    if (!pack) {
      const buyerName = str(form, "buyerName", 120), styleNumber = str(form, "styleNumber", 80), title = str(form, "title", 160);
      if (!buyerName || !styleNumber || !title) throw new Error("Buyer, style number and title are required.");
      if (await db.techPack.findFirst({ where: { orgId: user.orgId, buyerName, styleNumber } }))
        throw new Error("This buyer and style already exist. Open it and use Upload new version.");
      pack = await db.techPack.create({ data: { orgId: user.orgId, buyerName, styleNumber, title } });
    }
    const last = await db.techPackVersion.aggregate({ where: { techPackId: pack.id }, _max: { versionNo: true } });
    const v = await db.techPackVersion.create({ data: {
      techPackId: pack.id, versionNo: (last._max.versionNo ?? 0) + 1, fileName: safeName(file.name), mimeType,
      fileSize: file.size, fileSha256: createHash("sha256").update(bytes).digest("hex"), fileData: bytes, uploadedById: user.id,
      status: analyze ? "EXTRACTING" : "REVIEW", startedAt: analyze ? new Date() : null,
    } });
    id = v.id;
    await audit(user, "upload", "TechPackVersion", v.id, undefined, { fileName: v.fileName, sha256: v.fileSha256 });
    if (analyze) startExtraction(v.id, user.orgId, user.id);
    else await refreshRuleIssues(v.id);
  });
  redirect(`/versions/${id}`);
}

export async function analyzeVersion(form: FormData) {
  const user = await requireUser("upload");
  const id = str(form, "versionId", 40);
  await guard(`/versions/${id}`, async () => {
    const v = await versionForOrg(id, user.orgId);
    if (!aiConfigured()) throw new Error("No AI key is configured. Set GEMINI_API_KEY or ANTHROPIC_API_KEY on the server.");
    if (v.status === "APPROVED") throw new Error("Reopen the approved version before analyzing it again.");
    const worked = await db.extractedItem.count({ where: { versionId: id, origin: { not: "MANUAL" }, OR: [{ status: { not: "PENDING" } }, { bomLines: { some: {} } }] } });
    if (worked) throw new Error("This version already has reviewed entries or BOM lines. Upload the file as a new version so that work is not overwritten.");
    await guestAnalysis(user);
    if (!(await rateLimit(`extract:${user.orgId}`, 20, 3600))) throw new Error("Hourly analysis limit reached. Try again later.");
    const claimed = await db.techPackVersion.updateMany({ where: { id, status: { not: "EXTRACTING" } }, data: { status: "EXTRACTING", startedAt: new Date(), error: null } });
    if (!claimed.count) throw new Error("An analysis is already running.");
    await audit(user, "analyze", "TechPackVersion", id);
    startExtraction(id, user.orgId, user.id);
  });
}

async function editable(versionId: string, orgId: string) {
  const v = await versionForOrg(versionId, orgId);
  if (v.status === "APPROVED") throw new Error("This version is approved and locked. A manager can reopen it.");
  if (v.status === "EXTRACTING") throw new Error("Wait for the analysis to finish.");
  return v;
}

const ITEM_EDIT = ["label", "subject", "value", "unit", "size", "tolPlus", "tolMinus", "consumption", "price", "currency", "supplier", "color", "placement"] as const;

export async function reviewItem(form: FormData) {
  const user = await requireUser("review");
  const versionId = str(form, "versionId", 40), tab = str(form, "tab", 20);
  const path = `/versions/${versionId}?tab=${tab}`;
  await guard(path, async () => {
    await editable(versionId, user.orgId);
    const item = await db.extractedItem.findFirst({ where: { id: str(form, "id", 40), versionId } });
    if (!item) throw new Error("Entry not found.");
    const action = str(form, "action", 10);
    const changes: Record<string, string> = {};
    for (const k of ITEM_EDIT) if (form.has(k) && str(form, k) !== item[k]) changes[k] = str(form, k);
    const status = action === "confirm" ? "CONFIRMED" : action === "reject" ? "REJECTED" : Object.keys(changes).length ? "PENDING" : item.status;
    const original = Object.keys(changes).length && !item.original && item.origin !== "MANUAL" ? Object.fromEntries(ITEM_EDIT.map((k) => [k, item[k]])) : undefined;
    const updated = await db.extractedItem.update({ where: { id: item.id }, data: { ...changes, status, original, reviewedById: user.id, reviewedAt: new Date() } });
    await audit(user, `item.${action}`, "ExtractedItem", item.id, { status: item.status, ...Object.fromEntries(Object.keys(changes).map((k) => [k, item[k as keyof typeof item]])) }, { status: updated.status, ...changes });
    await refreshRuleIssues(versionId);
  });
}

export async function confirmVerified(form: FormData) {
  const user = await requireUser("review");
  const versionId = str(form, "versionId", 40), kind = str(form, "kind", 12) as ItemKind;
  const path = `/versions/${versionId}?tab=${str(form, "tab", 20)}`;
  await guard(path, async () => {
    await editable(versionId, user.orgId);
    const pending = await db.extractedItem.findMany({ where: { versionId, kind } });
    // Entries that take part in a disagreement must be decided one by one.
    const groups = new Map<string, Set<string>>();
    const gid = (i: (typeof pending)[number]) => `${i.key}|${norm(i.subject)}|${norm(i.size)}`;
    for (const i of pending) if (i.status !== "REJECTED" && kind !== "BOM") groups.set(gid(i), (groups.get(gid(i)) ?? new Set()).add(norm(`${i.value} ${i.unit}`)));
    const ids = pending.filter((i) => i.status === "PENDING" && i.quoteCheck === "VERIFIED" && !i.uncertain &&
      !(["MEASUREMENT"].includes(kind) && groups.get(gid(i))!.size > 1) &&
      !(kind === "FIELD" && !["color", "accessory", "label_spec", "packing", "washing", "testing", "stitch_detail", "print", "embroidery", "other"].includes(i.key) && groups.get(gid(i))!.size > 1)).map((i) => i.id);
    await db.extractedItem.updateMany({ where: { id: { in: ids } }, data: { status: "CONFIRMED", reviewedById: user.id, reviewedAt: new Date() } });
    await audit(user, "item.bulkConfirm", "TechPackVersion", versionId, undefined, { kind, ids });
    await refreshRuleIssues(versionId);
  });
}

export async function addItem(form: FormData) {
  const user = await requireUser("review");
  const versionId = str(form, "versionId", 40), kind = str(form, "kind", 12) as ItemKind, tab = str(form, "tab", 20);
  await guard(`/versions/${versionId}?tab=${tab}`, async () => {
    await editable(versionId, user.orgId);
    const label = str(form, "label", 200), value = str(form, "value");
    let data;
    if (kind === "FIELD") {
      const def = fieldDef(z.enum(FIELD_KEYS).parse(str(form, "key", 40)));
      if (!value) throw new Error("Enter a value.");
      data = { section: def.section, key: def.key, label: def.label, value, subject: str(form, "subject", 120), unit: str(form, "unit", 20) };
    } else if (kind === "MEASUREMENT") {
      if (!label || !value) throw new Error("Point of measure and value are required.");
      data = { section: "Measurements", key: str(form, "code", 40) || norm(label), label, value, size: str(form, "size", 20), unit: str(form, "unit", 20), tolPlus: str(form, "tolPlus", 20), tolMinus: str(form, "tolMinus", 20) };
    } else if (kind === "BOM") {
      if (!label) throw new Error("Enter the item name.");
      const category = z.enum(["FABRIC", "TRIM", "ACCESSORY", "PACKAGING"]).parse(str(form, "category", 12));
      data = { section: "BOM", key: category, label, value, placement: str(form, "placement", 120), subject: str(form, "placement", 120), color: str(form, "color", 80), unit: str(form, "unit", 20) };
    } else throw new Error("Unknown entry type.");
    const item = await db.extractedItem.create({ data: { ...data, versionId, kind, origin: "MANUAL", status: "CONFIRMED", reviewedById: user.id, reviewedAt: new Date(), sortOrder: 100000 } });
    await audit(user, "item.add", "ExtractedItem", item.id, undefined, data);
    await refreshRuleIssues(versionId);
  });
}

export async function resolveIssue(form: FormData) {
  const user = await requireUser("review");
  const versionId = str(form, "versionId", 40);
  await guard(`/versions/${versionId}?tab=issues`, async () => {
    await editable(versionId, user.orgId);
    const issue = await db.issue.findFirst({ where: { id: str(form, "id", 40), versionId } });
    if (!issue) throw new Error("Issue not found.");
    const resolution = str(form, "resolution", 500);
    if (!issue.resolved && !resolution) throw new Error("Write how the issue was resolved.");
    await db.issue.update({ where: { id: issue.id }, data: { resolved: !issue.resolved, resolution: issue.resolved ? "" : resolution } });
    await audit(user, issue.resolved ? "issue.reopen" : "issue.resolve", "Issue", issue.id, { resolved: issue.resolved }, { resolution });
  });
}

export async function saveQuestion(form: FormData) {
  const user = await requireUser("review");
  const versionId = str(form, "versionId", 40);
  await guard(`/versions/${versionId}?tab=questions`, async () => {
    await versionForOrg(versionId, user.orgId);
    const question = str(form, "question");
    if (!question) throw new Error("The question cannot be empty.");
    const data = { question, answer: str(form, "answer"), include: form.get("include") === "on" };
    const id = str(form, "id", 40);
    if (id) {
      const q = await db.question.findFirst({ where: { id, versionId } });
      if (!q) throw new Error("Question not found.");
      // An edited question is the user's own text from then on, so automatic refresh leaves it alone.
      await db.question.update({ where: { id }, data: { ...data, source: q.question === question ? q.source : "MANUAL" } });
      await audit(user, "question.update", "Question", id, q, data);
    } else {
      const q = await db.question.create({ data: { ...data, include: true, versionId, source: "MANUAL" } });
      await audit(user, "question.add", "Question", q.id, undefined, data);
    }
  });
}

export async function setApproval(form: FormData) {
  const user = await requireUser("approve");
  const id = str(form, "versionId", 40);
  await guard(`/versions/${id}`, async () => {
    const v = await versionForOrg(id, user.orgId);
    if (str(form, "action", 10) === "reopen") {
      if (v.status !== "APPROVED") return;
      await db.techPackVersion.update({ where: { id }, data: { status: "REVIEW", approvedAt: null, approvedById: null } });
      await audit(user, "version.reopen", "TechPackVersion", id);
      return;
    }
    if (v.status !== "REVIEW") throw new Error("Only a version under review can be approved.");
    await refreshRuleIssues(id);
    const [pending, confirmed, high] = await Promise.all([
      db.extractedItem.count({ where: { versionId: id, status: "PENDING" } }),
      db.extractedItem.count({ where: { versionId: id, status: "CONFIRMED" } }),
      db.issue.count({ where: { versionId: id, resolved: false, severity: "HIGH" } }),
    ]);
    if (!confirmed) throw new Error("Nothing has been confirmed yet.");
    if (pending) throw new Error(`${pending} entries are still waiting for review.`);
    if (high) throw new Error(`${high} high-severity issues are still open. Resolve each one with a note.`);
    await db.techPackVersion.update({ where: { id }, data: { status: "APPROVED", approvedAt: new Date(), approvedById: user.id } });
    await audit(user, "version.approve", "TechPackVersion", id);
  });
}

export async function generateBom(form: FormData) {
  const user = await requireUser("editBom");
  const versionId = str(form, "versionId", 40), path = `/versions/${versionId}?tab=bom`;
  let count = 0;
  await guard(path, async () => {
    await versionForOrg(versionId, user.orgId);
    const items = await db.extractedItem.findMany({ where: { versionId, kind: "BOM", status: "CONFIRMED", bomLines: { none: {} } }, orderBy: { sortOrder: "asc" } });
    if (!items.length) throw new Error("No new confirmed BOM entries. Confirm them on the BOM entries tab first.");
    // Numbers are copied only when the confirmed text is a plain number; otherwise the cell stays blank.
    const tryNum = (s: string) => { try { return parseAmount(s, "x"); } catch { return null; } };
    const r = await db.bomLine.createMany({ skipDuplicates: true, data: items.map((i) => {
      const consumption = tryNum(i.consumption), price = tryNum(i.price);
      const notes = [i.value, i.consumption && !consumption ? `Stated consumption: ${i.consumption}` : "", i.price && !price ? `Stated price: ${i.price}` : ""].filter(Boolean).join(". ");
      return { versionId, sourceItemId: i.id, category: i.key as BomCategory, item: i.label, description: notes, placement: i.placement, color: i.color, supplier: i.supplier, consumption, unit: i.unit, price, currency: i.currency };
    }) });
    count = r.count;
    await audit(user, "bom.generate", "TechPackVersion", versionId, undefined, { lines: count });
  });
  back(path, `${count} BOM lines created from confirmed entries.`, "notice");
}

const snapshot = (l: BomLine) => JSON.parse(JSON.stringify(l));

export async function saveBomLine(form: FormData) {
  const user = await requireUser("editBom");
  const versionId = str(form, "versionId", 40);
  await guard(`/versions/${versionId}?tab=bom`, async () => {
    await versionForOrg(versionId, user.orgId);
    const id = str(form, "id", 40), action = str(form, "action", 10);
    const line = id ? await db.bomLine.findFirst({ where: { id, versionId } }) : null;
    if (id && !line) throw new Error("BOM line not found.");
    if (line && (action === "approve" || action === "reject")) {
      if (!can(user.role, "approve")) throw new Error("Only a manager can approve or reject BOM lines.");
      if (Number(str(form, "revision")) !== line.revision) throw new Error("This line changed since you opened it. Review it again.");
      const status = action === "approve" ? "CONFIRMED" : "REJECTED";
      await db.bomLine.update({ where: { id }, data: { status } });
      await audit(user, `bom.${action}`, "BomLine", id, { status: line.status }, { status });
      return;
    }
    const item = str(form, "item", 200);
    if (!item) throw new Error("Item name is required.");
    const wastagePct = parseAmount(str(form, "wastagePct"), "Wastage %");
    if (wastagePct?.gt(100)) throw new Error("Wastage % cannot exceed 100.");
    const currency = str(form, "currency", 3).toUpperCase();
    if (currency && !/^[A-Z]{3}$/.test(currency)) throw new Error("Use a 3-letter currency code such as USD or BDT.");
    const data = {
      category: z.enum(["FABRIC", "TRIM", "ACCESSORY", "PACKAGING"]).parse(str(form, "category", 12)),
      item, description: str(form, "description"), placement: str(form, "placement", 120), color: str(form, "color", 80), supplier: str(form, "supplier", 120),
      consumption: parseAmount(str(form, "consumption"), "Consumption"), unit: str(form, "unit", 20), wastagePct, price: parseAmount(str(form, "price"), "Price"), currency,
    };
    if (!line) {
      const l = await db.bomLine.create({ data: { ...data, versionId } });
      await audit(user, "bom.add", "BomLine", l.id, undefined, snapshot(l));
      return;
    }
    const same = Object.entries(data).every(([k, v]) => String(v ?? "") === String(line[k as keyof BomLine] ?? ""));
    if (same) return;
    await db.$transaction(async (tx) => {
      const r = await tx.bomLine.updateMany({ where: { id, revision: Number(str(form, "revision")) }, data: { ...data, status: "PENDING", revision: { increment: 1 } } });
      if (!r.count) throw new Error("Someone else changed this line. Reload and try again.");
      await tx.bomRevision.create({ data: { lineId: id, revision: line.revision, snapshot: snapshot(line), userId: user.id } });
      await audit(user, "bom.update", "BomLine", id, snapshot(line), data, tx);
    });
  });
}

export async function setOrderQty(form: FormData) {
  const user = await requireUser("editBom");
  const versionId = str(form, "versionId", 40), tab = str(form, "tab", 20);
  await guard(`/versions/${versionId}?tab=${tab}`, async () => {
    const v = await versionForOrg(versionId, user.orgId);
    const raw = str(form, "orderQty", 12);
    if (raw && !/^[1-9]\d{0,7}$/.test(raw)) throw new Error("Order quantity must be a whole number above zero.");
    const orderQty = raw ? Number(raw) : null;
    await db.techPackVersion.update({ where: { id: versionId }, data: { orderQty } });
    await audit(user, "version.orderQty", "TechPackVersion", versionId, { orderQty: v.orderQty }, { orderQty });
  });
}

export async function addUser(form: FormData) {
  const user = await requireUser("manageUsers");
  await guard("/team", async () => {
    const email = z.email().safeParse(str(form, "email", 200).toLowerCase());
    const password = str(form, "password", 72);
    if (!email.success) throw new Error("Enter a valid email address.");
    if (password.length < 10) throw new Error("The password needs at least 10 characters.");
    if (await db.user.findUnique({ where: { email: email.data } })) throw new Error("That email is already in use.");
    const role = z.enum(["ADMIN", "MANAGER", "MERCHANDISER", "VIEWER"]).parse(str(form, "role", 20));
    const u = await db.user.create({ data: { orgId: user.orgId, email: email.data, name: str(form, "name", 100) || email.data, role, passwordHash: await bcrypt.hash(password, 12) } });
    await audit(user, "user.add", "User", u.id, undefined, { email: u.email, role });
  });
}

export async function toggleUser(form: FormData) {
  const user = await requireUser("manageUsers");
  await guard("/team", async () => {
    const u = await db.user.findFirst({ where: { id: str(form, "id", 40), orgId: user.orgId } });
    if (!u) throw new Error("User not found.");
    if (u.id === user.id) throw new Error("You cannot deactivate yourself.");
    await db.user.update({ where: { id: u.id }, data: { active: !u.active } });
    if (u.active) await db.session.deleteMany({ where: { userId: u.id } });
    await audit(user, "user.active", "User", u.id, { active: u.active }, { active: !u.active });
  });
}
