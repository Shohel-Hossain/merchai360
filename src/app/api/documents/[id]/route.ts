import { currentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { can } from "@/lib/permissions";
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const u = await currentUser();
  if (!u) return Response.json({ error: "Sign in required" }, { status: 401 });
  const d = await db.document.findFirst({ where: { id: (await params).id, orgId: u.orgId, ...(can(u.role, "approve") ? {} : { restricted: false }) } });
  if (!d) return Response.json({ error: "Not found" }, { status: 404 });
  const inline = d.mimeType === "application/pdf" || d.mimeType.startsWith("image/");
  return new Response(new Uint8Array(d.fileData), { headers: { "Content-Type": d.mimeType, "Content-Disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(d.fileName)}`, "Cache-Control": "private, no-store" } });
}
