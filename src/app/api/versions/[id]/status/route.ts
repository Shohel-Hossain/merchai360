import { currentUser } from "@/lib/auth";
import { db } from "@/lib/db";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return Response.json({ error: "Sign in required" }, { status: 401 });
  const v = await db.techPackVersion.findFirst({ where: { id: (await params).id, techPack: { orgId: user.orgId } }, select: { status: true, startedAt: true } });
  if (!v) return Response.json({ error: "Not found" }, { status: 404 });
  // A run that outlived any possible request was interrupted (restart or platform timeout).
  if (v.status === "EXTRACTING" && v.startedAt && Date.now() - v.startedAt.getTime() > 11 * 60_000) {
    await db.techPackVersion.update({ where: { id: (await params).id }, data: { status: "FAILED", error: "The analysis was interrupted. Please run it again." } });
    return Response.json({ status: "FAILED" });
  }
  return Response.json({ status: v.status });
}
