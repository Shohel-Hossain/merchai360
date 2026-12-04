import { currentUser } from "@/lib/auth";
import { db } from "@/lib/db";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return Response.json({ error: "Sign in required" }, { status: 401 });
  const v = await db.techPackVersion.findFirst({ where: { id: (await params).id, techPack: { orgId: user.orgId } } });
  if (!v) return Response.json({ error: "Not found" }, { status: 404 });
  const inline = v.mimeType === "application/pdf" || v.mimeType.startsWith("image/");
  return new Response(new Uint8Array(v.fileData), { headers: { "Content-Type": v.mimeType, "Content-Disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(v.fileName)}`, "Cache-Control": "private, no-store" } });
}
