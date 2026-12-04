import { currentUser } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { search } from "@/lib/search";
export async function GET(req: Request) {
  const u = await currentUser();
  if (!u) return Response.json({ error: "Sign in required" }, { status: 401 });
  const q = new URL(req.url).searchParams.get("q")?.trim() ?? "";
  return Response.json(q.length < 2 ? [] : await search(q, u.orgId, can(u.role, "approve")));
}
