import { currentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { CALCULATORS } from "@/lib/calculators";
import { fileResponse } from "@/lib/export/respond";
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const u = await currentUser();
  if (!u) return Response.json({ error: "Sign in required" }, { status: 401 });
  const c = await db.calculation.findFirst({ where: { id: (await params).id, orgId: u.orgId } });
  if (!c) return Response.json({ error: "Not found" }, { status: 404 });
  const def = CALCULATORS.find((x) => x.id === c.calculator)!, r = c.result as { steps: string[]; used: string[]; results: { label: string; value: string }[] };
  return fileResponse(`${def.name} - ${c.title}`, [
    { name: "Formula", columns: ["Formula"], rows: [[def.formula]] }, { name: "Inputs", columns: ["Input"], rows: r.used.map((x) => [x]) },
    { name: "Steps", columns: ["Step"], rows: r.steps.map((x) => [x]) }, { name: "Results", columns: ["Result", "Value"], rows: r.results.map((x) => [x.label, x.value]) },
  ], new URL(req.url).searchParams.get("format"));
}
