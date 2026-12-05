import ExcelJS from "exceljs";
import { currentUser } from "@/lib/auth";
import { COLUMNS } from "@/lib/order-import";
import { addDays, iso, today } from "@/lib/dates";

export async function GET() {
  if (!(await currentUser())) return Response.json({ error: "Sign in required" }, { status: 401 });
  const wb = new ExcelJS.Workbook(), ws = wb.addWorksheet("Orders"), t = today();
  ws.addRow([...COLUMNS]).font = { bold: true };
  // Two rows with one order number become one order with two sizes.
  for (const size of ["M", "L"]) ws.addRow(["EXAMPLE-001", "Example Buyer", "PO-1001", "ST-100", "Knit", 4.5, "USD", iso(t), iso(addDays(t, 120)), "Navy", size, 3000, "Confirmed", ""]);
  ws.columns.forEach((c) => { c.width = 16; });
  return new Response(new Uint8Array(await wb.xlsx.writeBuffer() as ArrayBuffer), { headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": 'attachment; filename="order-import-template.xlsx"' } });
}
