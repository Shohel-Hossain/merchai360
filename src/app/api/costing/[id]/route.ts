import { currentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { SUMMARY_ROWS, type CostData, type CostResult } from "@/lib/costing";
import { audit } from "@/lib/audit";
import { message } from "@/lib/action";
import { buyerQuote } from "@/lib/quote";
import type { Breakdown } from "@/lib/order";
import { fileResponse } from "@/lib/export/respond";
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const u = await currentUser();
  if (!u) return Response.json({ error: "Sign in required" }, { status: 401 });
  const v = await db.costVersion.findFirst({ where: { id: (await params).id, sheet: { orgId: u.orgId } }, include: { sheet: true } });
  if (!v) return Response.json({ error: "Not found" }, { status: 404 });
  const r = v.result as unknown as CostResult, d = v.data as unknown as CostData, p = new URL(req.url).searchParams;
  if (p.get("view") === "buyer") {
    try {
      const order = v.sheet.orderId ? await db.order.findFirst({ where: { id: v.sheet.orderId, orgId: u.orgId } }) : null, org = await db.organization.findUnique({ where: { id: u.orgId } });
      const t = (k: string) => (p.get(k) ?? "").trim().slice(0, 200);
      const q = buyerQuote({ styleNo: v.sheet.styleNo, buyer: v.sheet.buyerName, productType: v.sheet.productType, currency: v.sheet.currency, status: v.status, versionNo: v.versionNo, data: d, fob: r.proposedFob, order: order ? { quantity: order.quantity, buyerPo: order.buyerPo, breakdown: order.breakdown as Breakdown } : null, company: org?.name ?? "", validUntil: t("valid"), leadTime: t("lead"), terms: t("terms"), note: t("note") });
      const res = await fileResponse(q.title, q.sections, p.get("format"));
      if (res.ok) await audit(u, "export", "CostSheet", v.sheetId, undefined, { document: "buyer quotation", versionNo: v.versionNo });
      return res;
    } catch (e) { return Response.json({ error: message(e) }, { status: 400 }); }
  }
  return fileResponse(`Costing ${v.sheet.styleNo} v${v.versionNo} ${v.status}`, [
    { name: "Summary", columns: ["Item", `${r.currency} per piece`], rows: SUMMARY_ROWS.map(([l, g]) => [l, g(r) ?? "Incomplete"]) },
    { name: "Calculation lines", columns: ["Section", "Line", "Formula", "Cost / pc"], rows: Object.entries(r.sections).flatMap(([k, s]) => s.lines.map((l) => [k, l.name, l.formula, l.value])) },
    { name: "Rules and rates", columns: ["Setting", "Value"], rows: [["Wastage rule", d.rules.wastage], ["Profit rule", d.rules.profit], ["Profit %", d.profitPct], ["Buyer target", d.buyerTarget], ...d.rates.map((x) => [`1 ${x.currency}`, `${x.rate} ${r.currency}`]), ["Note", d.note]] },
    { name: "Missing inputs", columns: ["Missing"], rows: r.missing.map((m) => [m]) },
  ], new URL(req.url).searchParams.get("format"));
}
