import ExcelJS from "exceljs";
import { currentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { safeName, TYPES } from "@/lib/files";
import type { Sheet } from "@/lib/sheets";
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const u = await currentUser();
  if (!u) return Response.json({ error: "Sign in required" }, { status: 401 });
  const w = await db.workbook.findFirst({ where: { id: (await params).id, orgId: u.orgId } });
  if (!w) return Response.json({ error: "Not found" }, { status: 404 });
  const wb = new ExcelJS.Workbook();
  (w.sheets as unknown as Sheet[]).forEach((s, i) => {
    const ws = wb.addWorksheet(s.name.replace(/[*?:\\/\[\]]/g, " ").slice(0, 28) || `Sheet${i + 1}`);
    s.rows.forEach((r) => ws.addRow(r));
    // Formulas from the uploaded file are written back so the sheet keeps calculating.
    s.formulas?.forEach((f) => { const c = ws.getCell(f.cell); c.value = { formula: f.formula, result: c.value as number }; });
  });
  const name = safeName(w.name.replace(/\.(csv|xlsx)$/i, "") + ".xlsx");
  return new Response(new Uint8Array(await wb.xlsx.writeBuffer()), { headers: { "Content-Type": TYPES.xlsx, "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(name)}` } });
}
