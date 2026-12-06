import "server-only";
import { db } from "./db";
import { today } from "./dates";
import { blankCost, sanitizeCost, type CostData } from "./costing";
import type { OrgSettings } from "./fx";

type Spec = { styleNo: string; buyerName: string; productType: string; currency: string };
type Opts = { copyFrom?: string; auto?: boolean; preset?: boolean; bomVersionId?: string | null };

/** Builds the starting figures for a new costing so the merchandiser edits instead of typing. Only recorded facts are used: an earlier costing, the factory preset, the tech pack BOM, quotations. */
export async function startCosting(orgId: string, settings: OrgSettings, s: Spec, o: Opts): Promise<{ data: CostData; notes: string[] }> {
  const notes: string[] = [];
  let data: CostData | null = null;
  const latest = (sheetId: string) => db.costVersion.findFirst({ where: { sheetId, status: { not: "REJECTED" } }, orderBy: { versionNo: "desc" } });
  let src = o.copyFrom ? await db.costSheet.findFirst({ where: { id: o.copyFrom, orgId } }) : null;
  if (o.copyFrom && !src) throw new Error("The costing to copy was not found.");
  if (src && src.currency !== s.currency) throw new Error(`That costing is in ${src.currency}. Use ${src.currency} as the currency, or pick another costing.`);
  if (!src && o.auto) src = await db.costSheet.findFirst({ where: { orgId, currency: s.currency, productType: s.productType as "KNIT", buyerName: { equals: s.buyerName, mode: "insensitive" }, versions: { some: { status: { not: "REJECTED" } } } }, orderBy: { createdAt: "desc" } });
  const v = src ? await latest(src.id) : null;
  if (src && v) {
    data = sanitizeCost(v.data, s.currency);
    // The earlier style's selling prices must not carry over.
    data.proposedFob = ""; data.buyerTarget = "";
    notes.push(`Copied from ${src.styleNo} v${v.versionNo}. Check consumption and prices for this style.`);
  }
  if (!data) {
    data = o.preset && settings.costPreset ? sanitizeCost(settings.costPreset, s.currency) : blankCost(s.currency);
    if (o.bomVersionId) {
      const lines = await db.bomLine.findMany({ where: { versionId: o.bomVersionId, version: { techPack: { orgId } }, status: { not: "REJECTED" } } });
      if (!lines.length) throw new Error("That tech pack version has no BOM lines.");
      const base = (l: (typeof lines)[number]) => ({ name: l.item, consumption: l.consumption?.toString() ?? "", basis: "PIECE" as const, unit: l.unit, wastagePct: l.wastagePct?.toString() ?? "", price: l.price?.toString() ?? "", currency: l.currency });
      data.fabrics = lines.filter((l) => l.category === "FABRIC").map((l) => ({ ...blankCost(s.currency).fabrics[0], ...base(l), composition: l.description }));
      data.trims = lines.filter((l) => l.category !== "FABRIC").map(base);
      notes.push("Lines taken from the tech pack BOM.");
    }
  }
  // Blank prices are filled from the newest valid supplier quotation with the same item name.
  const blank = [...data.fabrics, ...data.trims].filter((l) => l.name.trim() && !l.price.trim());
  if (blank.length) {
    const quotes = await db.quotation.findMany({ where: { orgId, OR: [{ validUntil: null }, { validUntil: { gte: today() } }] }, orderBy: { createdAt: "desc" }, include: { supplier: true }, take: 500 });
    let filled = 0;
    for (const l of blank) {
      const q = quotes.find((x) => x.item.trim().toLowerCase() === l.name.trim().toLowerCase());
      if (!q) continue;
      l.price = q.price.toString(); if (!l.currency) l.currency = q.currency; filled++;
    }
    if (filled) notes.push(`${filled} price(s) filled from supplier quotations. Check them.`);
  }
  return { data, notes };
}
