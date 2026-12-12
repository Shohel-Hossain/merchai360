import { currentUser } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { loadControl } from "@/lib/control-load";
import { masterWorkbook } from "@/lib/master-workbook";
import { today } from "@/lib/dates";

export async function GET() {
  const u = await currentUser();
  if (!u) return Response.json({ error: "Sign in required" }, { status: 401 });
  const input = await loadControl(u.orgId, u.id);
  const buf = await masterWorkbook(input, today(), u.org.name || "Merchandising");
  await audit(u, "export", "Report", "master-workbook", undefined, { orders: input.orders.length });
  return new Response(new Uint8Array(buf), { headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": 'attachment; filename="order-to-shipment-workbook.xlsx"', "Cache-Control": "no-store" } });
}
