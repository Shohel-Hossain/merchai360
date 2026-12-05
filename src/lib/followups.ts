/** Chase messages built only from recorded facts. They are drafts: a person reads and sends them. */
import { diffDays, iso } from "./dates";
import { isOpen, type Input } from "./control";
import { pretty } from "./resources";

export type Contact = { id: string; name: string; contactPerson: string; email: string; phone: string };
export type Followup = { key: string; to: "Buyer" | "Supplier"; name: string; email: string; phone: string; subject: string; body: string; count: number; urgent: boolean };

/** WhatsApp needs a country code. Local Bangladeshi mobile numbers get 880; anything ambiguous is left for the user to pick. */
export function whatsappNumber(phone: string) {
  const first = phone.split(/[,;/]/)[0].trim(), d = first.replace(/\D/g, "");
  if (/^01\d{9}$/.test(d)) return `88${d}`;
  if (first.startsWith("+") && d.length >= 8 && d.length <= 15) return d;
  return /^8801\d{9}$/.test(d) ? d : "";
}

export function followups(input: Input, buyers: Contact[], suppliers: Contact[], now: Date, sender: string): Followup[] {
  const open = new Map(input.orders.filter((o) => isOpen(o.status)).map((o) => [o.id, o]));
  const hello = (c: Contact) => `Dear ${c.contactPerson.split(/[,;]/)[0].trim() || `${c.name} team`},`;
  const sign = `\n\nBest regards,${sender ? `\n${sender}` : "\n[Your name]"}`;
  const out: Followup[] = [];
  const push = (to: Followup["to"], c: Contact, subject: string, intro: string, lines: { text: string; urgent: boolean }[], ask: string) => {
    if (lines.length) out.push({ key: `${to}-${c.id}`, to, name: c.name, email: c.email.split(/[,;]/)[0].trim(), phone: c.phone, subject, count: lines.length, urgent: lines.some((l) => l.urgent), body: `${hello(c)}\n\n${intro}\n\n${lines.map((l, i) => `${i + 1}. ${l.text}`).join("\n")}\n\n${ask}${sign}` });
  };
  for (const b of buyers) {
    const lines: { text: string; urgent: boolean }[] = [];
    for (const s of input.samples) {
      const o = s.orderId ? open.get(s.orderId) : undefined;
      if (!o || o.buyerId !== b.id || s.status !== "SUBMITTED") continue;
      const wait = s.submittedDate ? diffDays(now, s.submittedDate) : 0;
      if (wait >= 3) lines.push({ text: `${pretty(s.type)} sample, style ${o.styleNo}, PO ${o.buyerPo}: submitted on ${iso(s.submittedDate)}, approval pending. Shipment date ${iso(o.shipmentDate)}.`, urgent: wait >= 10 });
    }
    push("Buyer", b, `Pending approvals: ${b.name}`, "May we follow up on the following, which are waiting for your approval:", lines, "Could you please share your comments or approval at the earliest, so that we can protect the shipment schedule?");
  }
  for (const s of suppliers) {
    const lines: { text: string; urgent: boolean }[] = [];
    for (const k of input.bookings) {
      const o = open.get(k.orderId);
      if (!o || k.supplierId !== s.id || ["IN_HOUSE", "CANCELLED", "REQUISITION"].includes(k.status) || !k.expectedDate) continue;
      const late = diffDays(now, k.expectedDate);
      if (late < -7) continue;
      lines.push({ text: `${k.item} for ${o.internalNo}, style ${o.styleNo}: required ${k.requiredQty.toString()} ${k.unit}, received ${k.receivedQty.toString()} ${k.unit}. Due ${iso(k.expectedDate)}${late > 0 ? ` (${late} day${late === 1 ? "" : "s"} overdue)` : ""}.`, urgent: late > 0 });
    }
    push("Supplier", s, `Delivery follow-up: ${s.name}`, "Please update us on the following deliveries:", lines, "Kindly confirm the delivery date and the quantity to be dispatched for each item today.");
  }
  return out.sort((a, b) => Number(b.urgent) - Number(a.urgent) || b.count - a.count);
}
