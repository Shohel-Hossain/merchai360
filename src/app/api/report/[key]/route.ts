import { currentUser } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { buildReport, orderSummary, REPORTS } from "@/lib/reports";
import { fileResponse } from "@/lib/export/respond";
export async function GET(req: Request, { params }: { params: Promise<{ key: string }> }) {
  const u = await currentUser();
  if (!u) return Response.json({ error: "Sign in required" }, { status: 401 });
  const { key } = await params, p = new URL(req.url).searchParams;
  const date = (k: string) => (/^\d{4}-\d{2}-\d{2}$/.test(p.get(k) ?? "") ? p.get(k)! : undefined);
  const r = key === "order" ? await orderSummary(p.get("id") ?? "", u.orgId) : REPORTS[key] ? { title: `${REPORTS[key]} report`, sections: (await buildReport(key, u.orgId, { buyerId: p.get("buyerId") || undefined, from: date("from"), to: date("to") }))! } : null;
  if (!r) return Response.json({ error: "Not found" }, { status: 404 });
  const res = await fileResponse(r.title, r.sections, p.get("format"));
  if (res.ok) await audit(u, "export", "Report", key, undefined, { format: p.get("format") });
  return res;
}
