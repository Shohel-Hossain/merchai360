import ExcelJS from "exceljs";
import { currentUser } from "@/lib/auth";
import { COST_COLUMNS } from "@/lib/costing-import";

export async function GET() {
  if (!(await currentUser())) return Response.json({ error: "Sign in required" }, { status: 401 });
  const wb = new ExcelJS.Workbook(), ws = wb.addWorksheet("Costing");
  ws.addRow([...COST_COLUMNS]).font = { bold: true };
  ws.addRow(["Fabric", "Single jersey", 12, "Dozen", "kg", 5, 5.5, "USD"]);
  ws.addRow(["Trim", "Main label", 1, "Piece", "pcs", 0, 0.02, "USD"]);
  ws.addRow(["CM", "Sewing", 9, "Dozen", "", "", "", "USD"]);
  ws.columns.forEach((c) => { c.width = 20; });
  return new Response(new Uint8Array(await wb.xlsx.writeBuffer() as ArrayBuffer), { headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": 'attachment; filename="costing-template.xlsx"' } });
}
