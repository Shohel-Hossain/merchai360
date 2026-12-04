import ExcelJS from "exceljs";
import mammoth from "mammoth";
import { extractText, getDocumentProxy } from "unpdf";
import type Anthropic from "@anthropic-ai/sdk";
import { TYPES } from "./files";

export type Prepared = {
  blocks: Anthropic.ContentBlockParam[];
  /** Text layer by page (PDF) or a single entry (DOCX/XLSX). null = nothing to check quotes against. */
  pages: string[] | null;
  paged: boolean;
};

const MAX_TEXT = 600_000;

export async function pdfPages(data: Uint8Array): Promise<string[]> {
  const doc = await getDocumentProxy(new Uint8Array(data));
  const { text } = await extractText(doc, { mergePages: false });
  return text;
}

export async function xlsxText(data: Uint8Array): Promise<string> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(Buffer.from(data) as unknown as ExcelJS.Buffer);
  const out: string[] = [];
  wb.eachSheet((ws) => {
    out.push(`### Sheet: ${ws.name}`);
    ws.eachRow((row) => {
      const cells: string[] = [];
      row.eachCell((c) => {
        if (c.isMerged && c.master.address !== c.address) return;
        const t = c.text?.trim();
        if (t) cells.push(`[${c.address}] ${t}`);
      });
      if (cells.length) out.push(cells.join(" | "));
    });
  });
  return out.join("\n");
}

export async function docxText(data: Uint8Array): Promise<string> {
  const { value: html } = await mammoth.convertToHtml(
    { buffer: Buffer.from(data) },
    { convertImage: mammoth.images.imgElement(async () => ({ src: "" })) },
  );
  return html
    .replace(/<t[dh][^>]*>[\s\S]*?<\/t[dh]>/g, (cell) => `${cell.replace(/<\/(p|li|h\d)>/g, " ").replace(/<[^>]+>/g, "").trim()} | `)
    .replace(/<\/(p|tr|h\d|li|table)>/g, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&")
    .replace(/\n{2,}/g, "\n").trim();
}

export async function prepareDocument(mime: string, data: Uint8Array): Promise<Prepared> {
  const b64 = () => Buffer.from(data).toString("base64");
  if (mime === TYPES.pdf) {
    let pages: string[] | null = null;
    try {
      pages = await pdfPages(data);
      if (!pages.some((p) => p.trim())) pages = null; // scanned: no text layer
    } catch { pages = null; }
    return { blocks: [{ type: "document", source: { type: "base64", media_type: "application/pdf", data: b64() } }], pages, paged: true };
  }
  if (mime === TYPES.png || mime === TYPES.jpg)
    return { blocks: [{ type: "image", source: { type: "base64", media_type: mime as "image/png" | "image/jpeg", data: b64() } }], pages: null, paged: false };
  const text = mime === TYPES.docx ? await docxText(data) : await xlsxText(data);
  if (!text.trim()) throw new Error("No readable text was found in this file. If it only contains pictures, export it to PDF and upload that.");
  if (text.length > MAX_TEXT) throw new Error("This file is too large to analyze in one pass. Split it and upload the parts as separate tech packs.");
  return { blocks: [{ type: "text", text: `<tech_pack_text>\n${text}\n</tech_pack_text>` }], pages: [text], paged: false };
}
