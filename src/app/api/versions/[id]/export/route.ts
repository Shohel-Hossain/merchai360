import { currentUser } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { exportData } from "@/lib/export/data";
import { toExcel } from "@/lib/export/excel";
import { toPdf } from "@/lib/export/pdf";
import { measurementSheet } from "@/lib/techpack-rules";
import { fileResponse } from "@/lib/export/respond";
import { safeName, TYPES } from "@/lib/files";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return Response.json({ error: "Sign in required" }, { status: 401 });
  const d = await exportData((await params).id, user.orgId);
  if (!d) return Response.json({ error: "Not found" }, { status: 404 });
  const format = new URL(req.url).searchParams.get("format");
  if (format !== "xlsx" && format !== "pdf") return Response.json({ error: "format must be xlsx or pdf" }, { status: 400 });
  if (new URL(req.url).searchParams.get("view") === "measurements") {
    if (!d.measurements.length) return Response.json({ error: "This tech pack has no measurements yet." }, { status: 400 });
    const sec = measurementSheet(d.measurements), title = `${d.v.techPack.styleNumber} v${d.v.versionNo} measurement sheet${d.v.status === "APPROVED" ? "" : " (DRAFT, not approved)"}`;
    await audit(user, "export", "TechPackVersion", d.v.id, undefined, { format, view: "measurements" });
    return fileResponse(title, [sec], format);
  }
  const body = format === "xlsx" ? await toExcel(d) : await toPdf(d);
  await audit(user, "export", "TechPackVersion", d.v.id, undefined, { format });
  const name = safeName(`${d.v.techPack.styleNumber} v${d.v.versionNo}.${format}`);
  return new Response(new Uint8Array(body), { headers: { "Content-Type": TYPES[format], "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(name)}`, "Cache-Control": "private, no-store" } });
}
