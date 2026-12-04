import { currentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { SUMMARY_ROWS, type CostData, type CostResult } from "@/lib/costing";
import { fileResponse } from "@/lib/export/respond";
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const u = await currentUser();
  if (!u) return Response.json({ error: "Sign in required" }, { status: 401 });
  const v = await db.costVersion.findFirst({ where: { id: (await params).id, sheet: { orgId: u.orgId } }, include: { sheet: true } });
  if (!v) return Response.json({ error: "Not found" }, { status: 404 });
  const r = v.result as unknown as CostResult, d = v.data as unknown as CostData;
  return fileResponse(`Costing ${v.sheet.styleNo} v${v.versionNo} ${v.status}`, [
    { name: "Summary", columns: ["Item", `${r.currency} per piece`], rows: SUMMARY_ROWS.map(([l, g]) => [l, g(r) ?? "Incomplete"]) },
    { name: "Calculation lines", columns: ["Section", "Line", "Formula", "Cost / pc"], rows: Object.entries(r.sections).flatMap(([k, s]) => s.lines.map((l) => [k, l.name, l.formula, l.value])) },
    { name: "Rules and rates", columns: ["Setting", "Value"], rows: [["Wastage rule", d.rules.wastage], ["Profit rule", d.rules.profit], ["Profit %", d.profitPct], ["Buyer target", d.buyerTarget], ...d.rates.map((x) => [`1 ${x.currency}`, `${x.rate} ${r.currency}`]), ["Note", d.note]] },
    { name: "Missing inputs", columns: ["Missing"], rows: r.missing.map((m) => [m]) },
  ], new URL(req.url).searchParams.get("format"));
}
