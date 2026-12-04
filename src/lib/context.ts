import { db } from "./db";
import { orderSummary } from "./reports";
import { exportData } from "./export/data";

export async function contextOptions(orgId: string) {
  const [orders, packs, sheets] = await Promise.all([
    db.order.findMany({ where: { orgId }, orderBy: { createdAt: "desc" }, take: 100 }),
    db.techPackVersion.findMany({ where: { techPack: { orgId } }, include: { techPack: true }, omit: { fileData: true }, orderBy: { createdAt: "desc" }, take: 100 }),
    db.costSheet.findMany({ where: { orgId }, orderBy: { createdAt: "desc" }, take: 100 }),
  ]);
  return [...orders.map((o) => ({ id: `order:${o.id}`, label: `Order ${o.internalNo} · ${o.styleNo}` })), ...packs.map((p) => ({ id: `tech:${p.id}`, label: `Tech pack ${p.techPack.styleNumber} v${p.versionNo}` })), ...sheets.map((s) => ({ id: `cost:${s.id}`, label: `Costing ${s.styleNo} (${s.currency})` }))];
}

/** Loads only records of the caller's organization. Restricted documents are never included. */
export async function buildContext(key: string, orgId: string): Promise<string> {
  const [type, id] = key.split(":");
  let data: unknown = null;
  if (type === "order") data = await orderSummary(id, orgId);
  if (type === "tech") { const d = await exportData(id, orgId); if (d) data = { style: d.v.techPack, status: d.v.status, specifications: d.fields.map((f) => ({ label: f.label, subject: f.subject, value: f.value, unit: f.unit, review: f.status })), measurements: d.measurements.map((m) => [m.label, m.size, m.value, m.unit, m.status]), bom: d.bom.map((b) => ({ item: b.item, consumption: b.consumption, unit: b.unit, price: b.price, currency: b.currency })), openIssues: d.v.issues.filter((i) => !i.resolved).map((i) => i.message) }; }
  if (type === "cost") data = await db.costSheet.findFirst({ where: { id, orgId }, include: { versions: { orderBy: { versionNo: "desc" }, take: 3 } } });
  return data ? JSON.stringify(data).slice(0, 80_000) : "";
}
