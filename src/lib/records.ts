import { db } from "./db";
import { parseDate } from "./dates";
import type { FieldSpec, Ref, Resource } from "./resources";

// The model name comes only from the fixed RESOURCES table.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const table = (m: Resource["model"], client: unknown = db) => (client as any)[m];

export async function refOptions(ref: Ref, orgId: string): Promise<{ id: string; label: string }[]> {
  const where = { orgId };
  if (ref === "buyer") return (await db.buyer.findMany({ where, orderBy: { name: "asc" } })).map((x) => ({ id: x.id, label: x.name }));
  if (ref === "supplier") return (await db.supplier.findMany({ where, orderBy: { name: "asc" } })).map((x) => ({ id: x.id, label: x.name }));
  if (ref === "order") return (await db.order.findMany({ where, orderBy: { createdAt: "desc" } })).map((x) => ({ id: x.id, label: `${x.internalNo} · ${x.styleNo}` }));
  if (ref === "techPack") return (await db.techPack.findMany({ where, orderBy: { createdAt: "desc" } })).map((x) => ({ id: x.id, label: `${x.styleNumber} · ${x.buyerName}` }));
  return (await db.user.findMany({ where: { ...where, active: true }, orderBy: { name: "asc" } })).map((x) => ({ id: x.id, label: x.name }));
}

function parseField(f: FieldSpec, raw: string) {
  if (!raw) {
    if (f.required) throw new Error(`${f.label} is required.`);
    return f.type === "text" || f.type === "textarea" || f.type === "email" || f.type === "currency" ? "" : null;
  }
  switch (f.type) {
    case "int": if (!/^\d{1,6}$/.test(raw)) throw new Error(`${f.label} must be a whole number.`); return Number(raw);
    case "decimal": if (!/^\d{1,12}(\.\d{1,4})?$/.test(raw)) throw new Error(`${f.label} must be a non-negative number with up to 4 decimals.`); return raw;
    case "date": return parseDate(raw, f.label);
    case "currency": { const c = raw.toUpperCase(); if (!/^[A-Z]{3}$/.test(c)) throw new Error(`${f.label}: use a 3-letter code such as USD or BDT.`); return c; }
    case "select": if (!f.options!.includes(raw)) throw new Error(`${f.label} is invalid.`); return raw;
    default: return raw.slice(0, f.type === "textarea" ? 10000 : 300);
  }
}

/** Validates a form against the resource definition. Linked records must belong to the same organization. */
export async function parseRecord(r: Resource, form: FormData, orgId: string) {
  const data: Record<string, unknown> = {};
  for (const f of r.fields) {
    const raw = String(form.get(f.name) ?? "").trim();
    data[f.name] = parseField(f, raw);
    if (f.type === "ref" && data[f.name] && !(await refOptions(f.ref!, orgId)).some((o) => o.id === data[f.name])) throw new Error(`${f.label} was not found.`);
  }
  if (r.model === "supplier" && data.rating != null && ((data.rating as number) < 1 || (data.rating as number) > 5)) throw new Error("Rating must be between 1 and 5.");
  return data;
}
