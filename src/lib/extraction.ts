import type { Origin, Prisma } from "../generated/prisma/client";
import { db } from "./db";
import { checkQuote, findRuleIssues, norm, questionFor } from "./analysis";
import { fieldDef } from "./catalog";
import { prepareDocument, type Prepared } from "./documents";
import { getProvider } from "./ai/provider";
import type { Extraction } from "./ai/schema";

export function toItems(x: Extraction, doc: Prepared, origin: Origin): Prisma.ExtractedItemCreateManyVersionInput[] {
  const src = (e: { page: number; location: string; quote: string; uncertain: boolean }) => {
    const page = e.page > 0 ? e.page : null;
    return { page, location: e.location, quote: e.quote, uncertain: e.uncertain, quoteCheck: checkQuote(e.quote, page, doc.pages, doc.paged), origin };
  };
  const rows: Omit<Prisma.ExtractedItemCreateManyVersionInput, "sortOrder">[] = [
    ...x.fields.filter((f) => f.value.trim()).map((f) => ({
      kind: "FIELD" as const, section: fieldDef(f.key).section, key: f.key, subject: f.subject,
      label: f.label || fieldDef(f.key).label, value: f.value, unit: f.unit, ...src(f),
    })),
    ...x.measurements.map((m) => ({
      kind: "MEASUREMENT" as const, section: "Measurements", key: m.code || norm(m.name), label: m.name, size: m.size,
      value: m.value, unit: m.unit, tolPlus: m.tolPlus, tolMinus: m.tolMinus, ...src(m),
    })),
    ...x.bom.map((b) => ({
      kind: "BOM" as const, section: "BOM", key: b.category, subject: b.placement, label: b.item, value: b.description,
      placement: b.placement, color: b.color, supplier: b.supplier, consumption: b.consumption, unit: b.unit,
      price: b.price, currency: b.currency, ...src(b),
    })),
  ];
  return rows.map((r, i) => ({ ...r, sortOrder: i }));
}

/** Replaces the AI results of a version. Manual entries are kept. */
export async function saveExtraction(versionId: string, x: Extraction, doc: Prepared, origin: "AI" | "DEMO", model: string) {
  const items = toItems(x, doc, origin);
  await db.$transaction(async (tx) => {
    await tx.bomLine.deleteMany({ where: { versionId, sourceItem: { origin: { not: "MANUAL" } } } });
    await tx.extractedItem.deleteMany({ where: { versionId, origin: { not: "MANUAL" } } });
    await tx.issue.deleteMany({ where: { versionId } });
    await tx.question.deleteMany({ where: { versionId, source: { not: "MANUAL" } } });
    await tx.extractedItem.createMany({ data: items.map((i) => ({ ...i, versionId })) });
    await tx.issue.createMany({ data: x.issues.map((i) => ({ ...i, versionId, source: origin })) });
    await tx.question.createMany({ data: x.questions.map((q) => ({ ...q, versionId, source: origin })) });
    await tx.techPackVersion.update({ where: { id: versionId }, data: { status: "REVIEW", summary: x.summary, model, error: null, isDemo: origin === "DEMO" } });
    await refreshRuleIssues(versionId, tx);
  }, { timeout: 30000 });
}

/** Recomputes deterministic missing/conflict checks after extraction or any review edit. */
export async function refreshRuleIssues(versionId: string, tx: Prisma.TransactionClient = db) {
  const items = await tx.extractedItem.findMany({ where: { versionId } });
  const found = findRuleIssues(items);
  const existing = await tx.issue.findMany({ where: { versionId, source: "RULE" } });
  const keep = new Set(found.map((f) => f.message));
  await tx.issue.deleteMany({ where: { id: { in: existing.filter((e) => !keep.has(e.message)).map((e) => e.id) } } });
  const have = new Set(existing.map((e) => e.message));
  const fresh = found.filter((f) => !have.has(f.message));
  if (fresh.length) await tx.issue.createMany({ data: fresh.map((f) => ({ ...f, versionId, source: "RULE" })) });
  // Questions derived from rules follow the same lifecycle; answered ones are preserved.
  const wanted = found.map((f) => ({ question: questionFor(f), reason: "Automatic completeness check" }));
  await tx.question.deleteMany({ where: { versionId, source: "RULE", answer: "", question: { notIn: wanted.map((w) => w.question) } } });
  const asked = new Set((await tx.question.findMany({ where: { versionId, source: "RULE" } })).map((q) => q.question));
  const add = wanted.filter((w) => !asked.has(w.question));
  if (add.length) await tx.question.createMany({ data: add.map((q) => ({ ...q, versionId, source: "RULE" })) });
}

/** Runs after the response is sent. The caller has already set status EXTRACTING. */
export async function runExtraction(versionId: string, orgId: string, userId: string) {
  let model = process.env.ANTHROPIC_MODEL || "claude-opus-5-5";
  try {
    const v = await db.techPackVersion.findFirstOrThrow({ where: { id: versionId, techPack: { orgId } } });
    const doc = await prepareDocument(v.mimeType, v.fileData);
    const r = await getProvider().extractTechPack(doc);
    model = r.model;
    await db.aiUsageLog.create({ data: { orgId, userId, versionId, model, inputTokens: r.inputTokens, outputTokens: r.outputTokens, success: true } });
    await saveExtraction(versionId, r.data, doc, "AI", model);
  } catch (e) {
    const error = (e instanceof Error ? e.message : String(e)).slice(0, 500);
    console.error("Extraction failed", versionId, error);
    await db.aiUsageLog.create({ data: { orgId, userId, versionId, model, success: false, error } });
    await db.techPackVersion.update({ where: { id: versionId }, data: { status: "FAILED", error } });
  }
}
