/** Everything the system does by itself, as pure rules. It creates drafts and moves statuses forward on evidence; it never approves, sends or undoes. */
import Decimal from "decimal.js";
import { addDays, iso } from "./dates";
import { completable, UNDATED, type Done, type Facts, type Step } from "./tna-facts";
import type { CostData } from "./costing";
import type { Entry } from "./production";
import { pretty } from "./resources";

export const RULES = [
  ["tna", "TNA calendar", "Create a calendar for new orders and tick steps that records prove."],
  ["samples", "Sample plan", "For a confirmed order with no samples, request proto, fit, size set, PP and TOP with due dates. A rejected sample gets its next revision."],
  ["bookings", "Booking requisitions", "For a confirmed order with no bookings, draft fabric and trim requisitions with quantities from the approved costing, or from the approved tech pack BOM when there is no costing."],
  ["materials", "Material status", "Move a booking to booked, partial or in-house from its quantities."],
  ["status", "Order status", "Move an order to in production when cutting starts, and to shipped when a ship date is entered."],
] as const;
export type RuleKey = (typeof RULES)[number][0];
export type RuleSettings = Partial<Record<RuleKey, boolean>>;
export const enabled = (s: RuleSettings | undefined, k: RuleKey) => s?.[k] !== false;

export type BookingState = { id: string; materialType: string; status: string; requiredQty: { toString(): string }; bookedQty: { toString(): string }; receivedQty: { toString(): string }; bookingDate: Date | null };
export type SampleState = { id: string; type: string; status: string; revision: number; styleNo: string; ownerId: string | null; submittedDate: Date | null; decisionDate: Date | null };
export type OrderState = {
  id: string; styleNo: string; status: string; quantity: number; shipmentDate: Date; shippedDate: Date | null; merchandiserId: string | null;
  tna: (Step & { id: string; notes: string })[]; samples: SampleState[]; bookings: BookingState[]; production: Entry[]; inspections?: { stage: string; result: string; date: Date }[];
  costing: { versionNo: number; data: CostData } | null;
  /** Confirmed BOM lines of the approved tech pack. Used for requisitions only when there is no approved costing. */
  bom?: { versionNo: number; lines: BomReq[] } | null;
};
export type BomReq = { item: string; category: string; consumption: { toString(): string } | null; wastagePct: { toString(): string } | null; unit: string; color: string };
export type NewSample = { type: string; revision: number; requiredDate: Date; marker: { action: string; entityId: string }; styleNo: string; ownerId: string | null; comments: string };
export type NewBooking = { materialType: "FABRIC" | "TRIM" | "PACKAGING"; item: string; requiredQty: string; unit: string; notes: string };

const OPEN = ["NEW", "CONFIRMED", "IN_PRODUCTION"], WORKING = ["CONFIRMED", "IN_PRODUCTION"];
export const SAMPLE_PLAN: [string, number][] = [["PROTO", -75], ["FIT", -60], ["SIZE_SET", -45], ["PP", -33], ["TOP", -10]];
const RANK = ["REQUISITION", "BOOKED", "PARTIAL", "IN_HOUSE"];

export function materialStatus(b: BookingState) {
  if (b.status === "CANCELLED") return b.status;
  const [need, booked, got] = [b.requiredQty, b.bookedQty, b.receivedQty].map((x) => Number(x.toString()));
  const proven = need > 0 && got >= need ? "IN_HOUSE" : got > 0 ? "PARTIAL" : booked > 0 ? "BOOKED" : "REQUISITION";
  return RANK.indexOf(proven) > RANK.indexOf(b.status) ? proven : b.status;
}

/** Order quantity times costed consumption plus wastage, line by line. Lines with missing figures are left out rather than guessed. */
export function requisitions(c: NonNullable<OrderState["costing"]>, quantity: number): NewBooking[] {
  const NUM = /^\d{1,12}(\.\d{1,8})?$/;
  const line = (l: { name: string; consumption: string; basis: string; unit: string; wastagePct: string }, materialType: NewBooking["materialType"], detail = ""): NewBooking | null => {
    if (!l.name.trim() || !l.unit.trim() || !NUM.test(l.consumption.trim()) || !NUM.test(l.wastagePct.trim())) return null;
    const cons = new Decimal(l.consumption.trim()), w = new Decimal(l.wastagePct.trim()), grossUp = c.data.rules.wastage === "GROSS_UP";
    if (cons.isZero() || (grossUp && w.gte(100))) return null;
    const per = cons.div(l.basis === "DOZEN" ? 12 : 1), each = grossUp ? per.div(new Decimal(1).sub(w.div(100))) : per.mul(w.div(100).add(1));
    const whole = /^(pc|pcs|piece|pieces|set|sets)$/i.test(l.unit.trim());
    const qty = each.mul(quantity).toDecimalPlaces(whole ? 0 : 2, Decimal.ROUND_UP);
    return { materialType, item: [l.name.trim(), detail].filter(Boolean).join(", ").slice(0, 300), requiredQty: qty.toString(), unit: l.unit.trim().slice(0, 20), notes: `Drafted from approved costing v${c.versionNo}: ${quantity} pcs x ${cons} per ${l.basis === "DOZEN" ? "dozen" : "piece"}, wastage ${w}%. Check before booking.` };
  };
  return [
    ...c.data.fabrics.map((f) => line(f, "FABRIC", [f.composition, f.gsm && `${f.gsm} GSM`].filter((x) => x && !f.name.toLowerCase().includes(x.toLowerCase())).join(", "))),
    ...c.data.trims.map((t) => line(t, /carton|poly|tissue/i.test(t.name) ? "PACKAGING" : "TRIM")),
  ].filter((x): x is NewBooking => !!x);
}

/** Requisitions from confirmed tech pack BOM lines. A line missing consumption, wastage or unit is left out, never guessed. */
export function bomRequisitions(b: NonNullable<OrderState["bom"]>, quantity: number): NewBooking[] {
  const out: NewBooking[] = [];
  for (const l of b.lines) {
    if (!l.item.trim() || !l.unit.trim() || l.consumption == null || l.wastagePct == null) continue;
    const cons = new Decimal(l.consumption.toString()), w = new Decimal(l.wastagePct.toString());
    if (cons.isZero()) continue;
    const whole = /^(pc|pcs|piece|pieces|set|sets)$/i.test(l.unit.trim());
    const qty = cons.mul(quantity).mul(w.div(100).add(1)).toDecimalPlaces(whole ? 0 : 2, Decimal.ROUND_UP);
    out.push({ materialType: l.category === "FABRIC" ? "FABRIC" : l.category === "PACKAGING" ? "PACKAGING" : "TRIM", item: [l.item.trim(), l.color.trim()].filter(Boolean).join(", ").slice(0, 300), requiredQty: qty.toString(), unit: l.unit.trim().slice(0, 20), notes: `Drafted from approved tech pack v${b.versionNo} BOM: ${quantity} pcs × ${cons} ${l.unit.trim()} per piece + ${w}% wastage. Check before booking.` });
  }
  return out;
}

export type Plan = { calendar: boolean; bookingUpdates: { id: string; from: string; to: string }[]; newBookings: NewBooking[]; newSamples: NewSample[]; status: string | null; ticks: Done[] };
export const hasWork = (p: Plan) => p.calendar || !!(p.bookingUpdates.length || p.newBookings.length || p.newSamples.length || p.status || p.ticks.length);

/** `done` holds markers of one-time automations already performed, so something a person deletes is not recreated. */
export function planOrder(o: OrderState, settings: RuleSettings | undefined, done: Set<string>, now: Date): Plan {
  const on = (k: RuleKey) => enabled(settings, k);
  const plan: Plan = { calendar: false, bookingUpdates: [], newBookings: [], newSamples: [], status: null, ticks: [] };
  if (o.status === "CANCELLED") return plan;
  plan.calendar = on("tna") && !o.tna.length && OPEN.includes(o.status);
  const bookings = o.bookings.map((b) => {
    const to = on("materials") ? materialStatus(b) : b.status;
    if (to !== b.status) plan.bookingUpdates.push({ id: b.id, from: b.status, to });
    return { ...b, status: to };
  });
  let status = o.status;
  if (on("status") && o.shippedDate && OPEN.includes(status)) status = "SHIPPED";
  if (WORKING.includes(status)) {
    if (on("bookings") && !o.bookings.length && (o.costing || o.bom) && !done.has(`auto.bookings:${o.id}`)) plan.newBookings = o.costing ? requisitions(o.costing, o.quantity) : bomRequisitions(o.bom!, o.quantity);
    if (on("samples")) {
      const base = { styleNo: o.styleNo, ownerId: o.merchandiserId };
      if (!o.samples.length && !done.has(`auto.samples:${o.id}`)) {
        // Dates already gone are not invented as overdue work.
        for (const [type, offset] of SAMPLE_PLAN) { const requiredDate = addDays(o.shipmentDate, offset); if (requiredDate >= now) plan.newSamples.push({ ...base, type, revision: 1, requiredDate, marker: { action: "auto.samples", entityId: o.id }, comments: "From the automatic sample plan" }); }
      }
      for (const s of o.samples) if (s.status === "REJECTED" && !o.samples.some((x) => x.type === s.type && x.revision > s.revision) && !done.has(`auto.resubmit:${s.id}`))
        plan.newSamples.push({ ...base, styleNo: s.styleNo, ownerId: s.ownerId, type: s.type, revision: s.revision + 1, requiredDate: addDays(now, 7), marker: { action: "auto.resubmit", entityId: s.id }, comments: `Resubmission of the ${pretty(s.type).toLowerCase()} sample rejected${s.decisionDate ? ` on ${iso(s.decisionDate)}` : ""}` });
    }
  }
  if (on("tna")) {
    const facts: Facts = { status, shippedDate: o.shippedDate, samples: o.samples, bookings, production: o.production, quantity: o.quantity, inspections: o.inspections };
    plan.ticks = completable(o.tna, facts, now);
  }
  const cutting = o.production.some((p) => p.cut > 0) || o.tna.some((t) => /^cutting start$/i.test(t.name) && (t.status === "DONE" || plan.ticks.some((d) => d.seq === t.seq)));
  if (on("status") && status === "CONFIRMED" && cutting) status = "IN_PRODUCTION";
  if (status !== o.status) plan.status = status;
  return plan;
}

export const tickNote = (d: Done) => `Auto: ${d.because}${d.recorded ? "" : ` (${UNDATED})`}`;
