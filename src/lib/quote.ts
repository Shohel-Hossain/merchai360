/** The sheet a buyer receives: price and specification only. Costs, wastage and profit never appear here. Pure. */
import type { CostData } from "./costing";
import type { Breakdown } from "./order";
import type { Section } from "./export/table";

export type QuoteInput = { styleNo: string; buyer: string; productType: string; currency: string; status: string; versionNo: number; data: CostData; fob: string | null; order?: { quantity: number; breakdown: Breakdown; buyerPo: string } | null; company: string; validUntil: string; leadTime: string; terms: string; note: string };

export function buyerQuote(q: QuoteInput): { title: string; sections: Section[] } {
  if (!q.fob) throw new Error("Enter a proposed FOB price in the costing and save it as a version first. The quote shows only that price.");
  const draft = q.status !== "APPROVED";
  const fabrics = q.data.fabrics.filter((f) => f.name.trim()).map((f) => [f.name, f.composition, f.gsm ? `${f.gsm} GSM` : "", f.width]);
  const rows: [string, string][] = [["Company", q.company], ["Style", q.styleNo], ["Buyer", q.buyer], ["Product", q.productType], ["Price per piece", `${q.fob} ${q.currency}`], ["Lead time", q.leadTime], ["Payment terms", q.terms], ["Valid until", q.validUntil], ["Notes", q.note]];
  if (q.order) rows.splice(5, 0, ["Quantity", `${q.order.quantity.toLocaleString("en-US")} pcs`], ["Buyer PO", q.order.buyerPo]);
  if (draft) rows.push(["Status", "Draft: this price has not been approved internally"]);
  const sections: Section[] = [{ name: "Quotation", columns: ["Field", "Value"], rows: rows.filter((r) => r[1]) }];
  if (fabrics.length) sections.push({ name: "Fabric", columns: ["Fabric", "Composition", "Weight", "Width"], rows: fabrics });
  if (q.order?.breakdown.length) sections.push({ name: "Color and size", columns: ["Color", "Size", "Quantity"], rows: q.order.breakdown.flatMap((c) => c.sizes.filter((s) => s.qty).map((s) => [c.color, s.size, s.qty])) });
  return { title: `${draft ? "DRAFT " : ""}Quotation ${q.styleNo}`, sections };
}
