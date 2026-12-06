import "server-only";
import Decimal from "decimal.js";
import { db } from "./db";
import { iso, today } from "./dates";
import { orderValue, type Breakdown } from "./order";
import { pack, readCarton } from "./packing";
import type { Section } from "./export/table";

const text = (q: Record<string, string | undefined>, k: string) => (q[k] ?? "").trim().slice(0, 120);

/** Draft shipping papers from recorded order data and the figures typed on the page. Nothing is assumed or stored. */
export async function shipmentDoc(orgId: string, kind: "packing" | "invoice", q: Record<string, string | undefined>): Promise<{ title: string; sections: Section[] } | null> {
  const o = await db.order.findFirst({ where: { id: q.orderId ?? "", orgId }, include: { buyer: true } });
  if (!o) return null;
  const org = await db.organization.findUnique({ where: { id: orgId } });
  const lc = await db.letterOfCredit.findFirst({ where: { orgId, orderId: o.id, status: "OPEN" }, orderBy: { createdAt: "desc" } });
  const bd = o.breakdown as Breakdown;
  const head: (string | null)[][] = [["Exporter", org?.name ?? ""], ["Buyer", o.buyer.name], ["Buyer PO", o.buyerPo], ["Order", o.internalNo], ["Style", o.styleNo], ["Invoice no.", text(q, "invoiceNo")], ["Date", iso(today())],
    ["Incoterm", text(q, "incoterm")], ["Port of loading", text(q, "loading")], ["Destination", text(q, "destination")], ["LC no.", lc ? `${lc.lcNo}${lc.bank ? `, ${lc.bank}` : ""}` : ""]].filter((r) => r[1]);
  const details = { name: "Details", columns: ["Field", "Value"], rows: head };
  if (kind === "invoice") {
    const lines = bd.flatMap((c) => c.sizes.filter((s) => s.qty).map((s) => [c.color, s.size, s.qty, o.unitPrice.toString(), orderValue(s.qty, o.unitPrice).toFixed(2)]));
    const total = new Decimal(lines.reduce((a, l) => a.add(l[4] as string), new Decimal(0)));
    return { title: `DRAFT commercial invoice ${o.internalNo}`, sections: [details, { name: "Goods", columns: ["Color", "Size", "Quantity", `Unit price ${o.currency}`, `Amount ${o.currency}`], rows: [...lines, ["Total", "", o.quantity, "", total.toFixed(2)]] }] };
  }
  const c = readCarton(q), p = pack(bd, c);
  return { title: `DRAFT packing list ${o.internalNo}`, sections: [details,
    { name: "Cartons", columns: ["Carton nos.", "Color", "Size", "Pieces", "Cartons", "Pieces per carton", "Part carton pieces"], rows: [...p.lines.map((l) => [`${l.from}-${l.to}`, l.color, l.size, l.qty, l.cartons, c.perCarton, l.loose || ""]), ["Total", "", "", p.pieces, p.cartons, "", ""]] },
    { name: "Measurement", columns: ["Field", "Value"], rows: [["Carton size cm", `${c.lengthCm} x ${c.widthCm} x ${c.heightCm}`], ["Total CBM", p.cbm], ["Total net weight kg", p.netKg ?? "Not entered"], ["Total gross weight kg", p.grossKg ?? "Not entered"], ...(p.partCartons && (p.netKg || p.grossKg) ? [["Note", `Weights count ${p.partCartons} part carton(s) as full. Correct them before use.`]] : [])] },
  ] };
}
