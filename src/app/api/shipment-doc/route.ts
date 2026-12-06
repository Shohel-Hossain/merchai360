import { currentUser } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { message } from "@/lib/action";
import { shipmentDoc } from "@/lib/shipment-doc";
import { fileResponse } from "@/lib/export/respond";

export async function GET(req: Request) {
  const u = await currentUser();
  if (!u) return Response.json({ error: "Sign in required" }, { status: 401 });
  const q = Object.fromEntries(new URL(req.url).searchParams), kind = q.doc === "invoice" ? "invoice" : "packing";
  try {
    const d = await shipmentDoc(u.orgId, kind, q);
    if (!d) return Response.json({ error: "Not found" }, { status: 404 });
    const res = await fileResponse(d.title, d.sections, q.format ?? null);
    if (res.ok) await audit(u, "export", "order", q.orderId, undefined, { document: kind, format: q.format });
    return res;
  } catch (e) { return Response.json({ error: message(e) }, { status: 400 }); }
}
