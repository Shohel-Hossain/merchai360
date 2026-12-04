import { currentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { safeName } from "@/lib/files";
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const u = await currentUser();
  if (!u) return Response.json({ error: "Sign in required" }, { status: 401 });
  const e = await db.emailDraft.findFirst({ where: { id: (await params).id, orgId: u.orgId } });
  if (!e) return Response.json({ error: "Not found" }, { status: 404 });
  const head = (s: string) => s.replace(/[\r\n]+/g, " ");
  const eml = `To: ${head(e.to)}\r\nSubject: =?utf-8?B?${Buffer.from(head(e.subject)).toString("base64")}?=\r\nX-Unsent: 1\r\nMIME-Version: 1.0\r\nContent-Type: text/plain; charset=utf-8\r\n\r\n${e.body.replace(/\r?\n/g, "\r\n")}`;
  return new Response(eml, { headers: { "Content-Type": "message/rfc822", "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(safeName((e.subject || "draft") + ".eml"))}` } });
}
