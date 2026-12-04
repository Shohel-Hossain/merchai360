import type { IssueType, QuoteCheck, Severity } from "../generated/prisma/client";
import { FIELD_CATALOG, SINGLE_VALUED, fieldDef } from "./catalog";

export type ItemLike = { kind: string; key: string; subject: string; label: string; value: string; unit: string; size: string; tolPlus: string; tolMinus: string; location: string; page: number | null; status?: string };
export type RuleIssue = { type: IssueType; severity: Severity; message: string; location: string };

export const norm = (s: string) => s.normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim();
const squash = (s: string) => norm(s).replace(/[\s|]+/g, "");
const where = (i: ItemLike) => [i.page ? `p.${i.page}` : "", i.location].filter(Boolean).join(" ");

/** Checks that the quoted source text really occurs in the document's text layer. */
export function checkQuote(quote: string, page: number | null, pages: string[] | null, paged: boolean): QuoteCheck {
  if (!quote.trim()) return "NONE";
  if (!pages) return "UNCHECKABLE";
  const q = squash(quote);
  if (paged && page && pages[page - 1] && squash(pages[page - 1]).includes(q)) return "VERIFIED";
  const found = pages.some((p) => squash(p).includes(q));
  return found ? (paged ? "OTHER_PAGE" : "VERIFIED") : "NOT_FOUND";
}

export function findRuleIssues(all: ItemLike[]): RuleIssue[] {
  const items = all.filter((i) => i.status !== "REJECTED");
  const out: RuleIssue[] = [];
  const fields = items.filter((i) => i.kind === "FIELD");
  for (const f of FIELD_CATALOG) {
    if (f.required && !fields.some((i) => i.key === f.key && i.value.trim()))
      out.push({ type: "MISSING", severity: f.required, message: `${f.label} is not stated.`, location: "" });
  }
  const groups = new Map<string, ItemLike[]>();
  for (const i of items) {
    const id =
      i.kind === "FIELD" && SINGLE_VALUED.has(i.key) ? `F|${i.key}|${norm(i.subject)}` :
      i.kind === "MEASUREMENT" ? `M|${norm(i.key || i.label)}|${norm(i.size)}` : null;
    if (id) groups.set(id, [...(groups.get(id) ?? []), i]);
  }
  for (const g of groups.values()) {
    const distinct = new Set(g.map((i) => `${norm(i.value)} ${norm(i.unit)}`.trim()).filter(Boolean));
    if (distinct.size < 2) continue;
    const a = g[0];
    const name = a.kind === "FIELD" ? `${fieldDef(a.key).label}${a.subject ? ` (${a.subject})` : ""}` : `Measurement ${a.label}, size ${a.size || "not stated"}`;
    out.push({ type: "CONFLICT", severity: "HIGH", message: `${name} has different values: ${[...distinct].join(" vs ")}.`, location: g.map(where).filter(Boolean).join("; ") });
  }
  const measures = items.filter((i) => i.kind === "MEASUREMENT");
  if (!measures.length) out.push({ type: "MISSING", severity: "HIGH", message: "No measurement chart was found.", location: "" });
  const noTol = [...new Set(measures.filter((m) => !m.tolPlus && !m.tolMinus).map((m) => m.label))];
  if (noTol.length) out.push({ type: "MISSING", severity: "MEDIUM", message: `Tolerance is not stated for: ${noTol.join(", ")}.`, location: "" });
  const noUnit = [...new Set(measures.filter((m) => !m.unit).map((m) => m.label))];
  if (noUnit.length) out.push({ type: "MISSING", severity: "HIGH", message: `Measurement unit is not stated for: ${noUnit.join(", ")}.`, location: "" });
  if (!items.some((i) => i.kind === "BOM")) out.push({ type: "MISSING", severity: "MEDIUM", message: "No bill of materials items were found.", location: "" });
  return out;
}

export const questionFor = (i: RuleIssue) =>
  i.type === "CONFLICT" ? `Please confirm which is correct. ${i.message}` : `Could you please provide the following? ${i.message}`;
