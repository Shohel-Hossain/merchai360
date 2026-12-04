import { safeName, TYPES } from "../files";
import { tableExcel, tablePdf, type Section } from "./table";
export async function fileResponse(title: string, sections: Section[], format: string | null) {
  if (format !== "xlsx" && format !== "pdf") return Response.json({ error: "format must be xlsx or pdf" }, { status: 400 });
  const body = format === "xlsx" ? await tableExcel(title, sections) : await tablePdf(title, sections);
  return new Response(new Uint8Array(body), { headers: { "Content-Type": TYPES[format], "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(safeName(`${title}.${format}`))}`, "Cache-Control": "private, no-store" } });
}
