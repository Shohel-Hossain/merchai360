import { db } from "../db";
import { calcBom, totalsByCurrency } from "../bom";

export async function exportData(versionId: string, orgId: string) {
  const v = await db.techPackVersion.findFirst({
    where: { id: versionId, techPack: { orgId } }, omit: { fileData: true },
    include: { techPack: true, items: { orderBy: { sortOrder: "asc" } }, issues: true, questions: true, bomLines: { orderBy: [{ category: "asc" }, { item: "asc" }] } },
  });
  if (!v) return null;
  const items = v.items.filter((i) => i.status !== "REJECTED");
  return {
    v,
    fields: items.filter((i) => i.kind === "FIELD").sort((a, b) => a.section.localeCompare(b.section)),
    measurements: items.filter((i) => i.kind === "MEASUREMENT"),
    bom: v.bomLines.filter((l) => l.status !== "REJECTED").map((l) => ({ ...l, calc: calcBom(l, v.orderQty) })),
    totals: totalsByCurrency(v.bomLines, v.orderQty),
    banner: [
      v.isDemo ? "DEMO DATA (prepared sample, not live AI output)" : "",
      v.status === "APPROVED" ? "Specifications approved" : "DRAFT: specifications are not approved",
    ].filter(Boolean).join(" | "),
  };
}
export type ExportData = NonNullable<Awaited<ReturnType<typeof exportData>>>;
export const sourceRef = (i: { page: number | null; location: string; origin: string }) =>
  i.origin === "MANUAL" ? "Manual entry" : [i.page ? `p.${i.page}` : "", i.location].filter(Boolean).join(", ");
export const OTHER_COSTS = ["Knitting / yarn / processing (if not in fabric price)", "CM (cutting, making, finishing)", "Washing", "Printing", "Embroidery", "Testing and inspection", "Commercial (freight, bank, commission, insurance, documentation)", "Factory overhead", "Profit margin"];
