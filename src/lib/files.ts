export const maxUploadBytes = () => Number(process.env.MAX_UPLOAD_MB || 15) * 1024 * 1024;

export const TYPES = {
  pdf: "application/pdf",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
} as const;

/** Accept a file only when the extension is allowed and the leading bytes match it. */
export function detectType(name: string, bytes: Uint8Array): string {
  const ext = name.toLowerCase().split(".").pop() as keyof typeof TYPES;
  const mime = TYPES[ext];
  if (ext === ("doc" as string) || ext === ("xls" as string))
    throw new Error("Old .doc and .xls files are not supported. Save as .docx, .xlsx or PDF and upload again.");
  if (!mime) throw new Error("Unsupported file type. Upload PDF, DOCX, XLSX, JPG or PNG.");
  const starts = (...sig: number[]) => sig.every((b, i) => bytes[i] === b);
  const ok =
    ext === "pdf" ? starts(0x25, 0x50, 0x44, 0x46) :
    ext === "png" ? starts(0x89, 0x50, 0x4e, 0x47) :
    ext === "jpg" || ext === "jpeg" ? starts(0xff, 0xd8, 0xff) :
    starts(0x50, 0x4b, 0x03, 0x04);
  if (!ok) throw new Error(`The file content does not match the .${ext} extension.`);
  return mime;
}

export const safeName = (n: string) => n.replace(/[^\p{L}\p{N}._ -]+/gu, "_").slice(-120) || "upload";
