/** Merchandising control tower: pure rules, so every flag on the dashboard can be explained and tested. */
import { addDays, diffDays, iso } from "./dates";
import { riskOf } from "./tna";
import { techPackActions, type TP } from "./techpack-rules";
import { computeCost, marginAt, type CostData, type CostResult } from "./costing";
import { progress, type Entry } from "./production";
import { UNDATED } from "./tna-facts";
import { pretty } from "./resources";

type D = Date | null;
export type COrder = {
  id: string; internalNo: string; buyerPo: string; styleNo: string; status: string; quantity: number; currency: string; unitPrice: { toString(): string };
  shipmentDate: Date; shippedDate: D; merchandiserId: string | null; buyerId: string; buyer: { name: string }; techPackId?: string | null;
  tna: { id?: string; seq: number; name: string; planned: Date; actual: D; dependsOn: number | null; status: string; notes?: string | null }[];
};
export type CSample = { id: string; orderId: string | null; styleNo: string; type: string; status: string; requiredDate: D; submittedDate: D; decisionDate?: D; revision: number };
export type CBooking = { price?: { toString(): string } | null; currency?: string; id: string; supplierId?: string | null; orderId: string; item: string; materialType: string; status: string; requiredQty: { toString(): string }; receivedQty: { toString(): string }; unit: string; expectedDate: D; bookingDate?: D };
export type CSheet = { id: string; orderId: string | null; styleNo: string; currency?: string; versions: { versionNo: number; status: string; data?: unknown; result?: unknown }[] };
export type CInspection = { orderId: string; stage: string; result: string; date: Date };
export type CLc = { id: string; lcNo: string; orderId: string | null; currency: string; amount: { toString(): string }; latestShipment: Date; expiryDate: Date; status: string };
export type Input = { inspections?: CInspection[]; lcs?: CLc[]; production?: Entry[]; orders: COrder[]; samples: CSample[]; bookings: CBooking[]; sheets: CSheet[]; packs: { id: string; styleNo: string; versionNo: number }[]; techPacks?: TP[]; reminders: { id: string; title: string; due: Date }[] };

export type Level = "HIGH" | "MEDIUM" | "LOW";
export type Action = { level: Level; area: "LC" | "Inspection" | "Production" | "TNA" | "Sample" | "Material" | "Costing" | "Shipment" | "Tech pack" | "Reminder"; ref: string; text: string; due: D; href: string; email?: string; quick?: { kind: "tna" | "sample" | "reminder" | "costing"; id: string; label: string } };
export type Health = { order: COrder; light: "RED" | "AMBER" | "GREEN"; reasons: string[]; daysLeft: number; tnaPct: number | null; materialPct: number | null; sewnPct: number | null; margin: number | null; targetMargin: number | null; next: string; nextDate: D; pp: string; costing: string };

export const isOpen = (s: string) => ["NEW", "CONFIRMED", "IN_PRODUCTION"].includes(s);
const days = (n: number) => `${n} day${n === 1 ? "" : "s"}`;
/** Compares the finish date at the recent sewing speed with the plan, or with a week before shipment. */
function lateSewing(o: COrder, floor: ReturnType<typeof progress>) {
  if (!floor.finish) return "";
  const plan = o.tna.find((a) => /^production completion$/i.test(a.name))?.planned ?? addDays(o.shipmentDate, -7);
  return floor.finish > plan ? `At ${floor.perDay} pcs a day sewing ends ${iso(floor.finish)}, ${days(diffDays(floor.finish, plan))} after plan` : "";
}
/** A failure stays flagged until a later inspection of the same stage passes. Inputs are read in date order. */
function failedInspection(input: Input, orderId: string) {
  const latest = new Map<string, CInspection>();
  for (const i of [...(input.inspections ?? [])].filter((x) => x.orderId === orderId).sort((a, b) => +a.date - +b.date)) latest.set(i.stage, i);
  return [...latest.values()].find((i) => i.result === "FAIL");
}
/** The costing used for an order: approved if there is one, otherwise the latest. Only when currencies match. */
function costFor(o: COrder, input: Input) {
  const sheet = input.sheets.find((s) => s.orderId === o.id) ?? input.sheets.find((s) => s.styleNo === o.styleNo);
  if (!sheet || sheet.currency !== o.currency) return null;
  const vs = [...sheet.versions].sort((a, b) => b.versionNo - a.versionNo), cv = vs.find((v) => v.status === "APPROVED") ?? vs[0];
  return cv?.data && cv.result ? { data: cv.data as CostData, result: cv.result as CostResult, versionNo: cv.versionNo } : null;
}
export type Overrun = { id: string; item: string; costed: number; booked: number; currency: string; before: number | null; after: number | null };
/** Bookings priced above the costing for the same item. The margin is recomputed by the costing engine with the booked price swapped in. */
export function priceOverruns(o: COrder, input: Input): Overrun[] {
  const cf = costFor(o, input), out: Overrun[] = [];
  if (!cf) return out;
  const before = marginAt(cf.data, cf.result, o.unitPrice.toString());
  for (const b of input.bookings) {
    if (b.orderId !== o.id || b.status === "CANCELLED" || b.price == null || !b.currency) continue;
    const bp = b.price.toString();
    const name = b.item.trim().toLowerCase();
    for (const kind of ["fabrics", "trims"] as const) {
      const lines = cf.data[kind] as { name: string; unit: string; price: string; currency: string }[];
      const i = lines.findIndex((l) => l.name.trim() && (name === l.name.trim().toLowerCase() || name.startsWith(`${l.name.trim().toLowerCase()},`)));
      if (i < 0) continue;
      const l = lines[i], costed = Number(l.price), booked = Number(bp);
      // Different currency or unit cannot be compared honestly, so it is skipped.
      if (!Number.isFinite(costed) || costed <= 0 || l.currency.toUpperCase() !== b.currency.toUpperCase() || (b.unit && l.unit && b.unit.toLowerCase() !== l.unit.toLowerCase()) || booked <= costed * 1.005) continue;
      const changed = { ...cf.data, [kind]: lines.map((x, n) => (n === i ? { ...x, price: bp } : x)) } as CostData;
      const res = computeCost(changed, cf.result.currency), after = marginAt(changed, res, o.unitPrice.toString());
      out.push({ id: b.id, item: b.item, costed, booked, currency: b.currency, before: before?.marginPct ?? null, after: after?.marginPct ?? null });
    }
  }
  return out;
}
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : null);
const received = (b: CBooking) => { const need = Number(b.requiredQty.toString()); return need > 0 ? Math.min(1, Number(b.receivedQty.toString()) / need) : b.status === "IN_HOUSE" ? 1 : 0; };
const mail = (template: string, orderId: string, sample?: string) => `/email?template=${template}&orderId=${orderId}${sample ? `&sample=${sample}` : ""}`;

export function health(o: COrder, input: Input, now: Date): Health {
  const daysLeft = diffDays(o.shipmentDate, now);
  const samples = input.samples.filter((s) => s.orderId === o.id), books = input.bookings.filter((b) => b.orderId === o.id && b.status !== "CANCELLED");
  const fabric = books.filter((b) => b.materialType === "FABRIC" || b.materialType === "YARN");
  const risks = o.tna.map((a) => ({ a, ...riskOf(a, o.tna, now) }));
  const overdue = risks.filter((r) => r.risk === "OVERDUE"), worst = Math.max(0, ...overdue.map((r) => diffDays(now, r.a.planned)));
  const pp = samples.filter((s) => s.type === "PP").sort((a, b) => b.revision - a.revision)[0];
  const sheet = input.sheets.find((s) => s.orderId === o.id) ?? input.sheets.find((s) => s.styleNo === o.styleNo);
  const costing = !sheet ? "Not started" : sheet.versions.some((v) => v.status === "APPROVED") ? "Approved" : sheet.versions.some((v) => v.status === "SUBMITTED") ? "Awaiting approval" : "Draft";
  const red: string[] = [], amber: string[] = [];
  // Margin at the order price, from the approved costing if there is one, otherwise the latest.
  const cf = costFor(o, input), m = cf ? marginAt(cf.data, cf.result, o.unitPrice.toString()) : null;
  const target = cf ? Number(cf.data.profitPct) : NaN;
  const over = priceOverruns(o, input).filter((x) => x.after != null).sort((a, b) => a.after! - b.after!)[0];
  if (over && over.after! < 0) red.push(`Booked ${over.item} price makes the order a loss (${over.after}%)`);
  else if (over) amber.push(`Booked ${over.item} price cuts the margin to ${over.after}%`);
  if (m && m.marginPct < 0) red.push(`Order price ${o.unitPrice.toString()} ${o.currency} is below the costed price per piece (loss ${m.marginPct}%)`);
  else if (m && Number.isFinite(target) && target > 0 && m.marginPct < target - 0.005) amber.push(`Margin ${m.marginPct}% at the order price is below the ${target}% target`);
  if (daysLeft < 0) red.push(`Shipment date passed ${days(-daysLeft)} ago`);
  if (overdue.length) (worst > 7 || overdue.length >= 3 ? red : amber).push(`${overdue.length} TNA step(s) overdue, oldest ${days(worst)}`);
  if (daysLeft >= 0 && daysLeft <= 30 && (!fabric.length || fabric.some((b) => received(b) < 1))) red.push(fabric.length ? "Fabric not fully in-house with 30 days or less to ship" : "No fabric or yarn booking with 30 days or less to ship");
  else if (daysLeft <= 75 && !fabric.length) amber.push("No fabric or yarn booking yet");
  if (pp?.status === "REJECTED") red.push("PP sample rejected");
  else if (daysLeft >= 0 && daysLeft <= 45 && pp?.status !== "APPROVED") amber.push("PP sample not approved");
  const late = books.filter((b) => b.expectedDate && b.expectedDate < now && b.status !== "IN_HOUSE");
  if (late.length) amber.push(`${late.length} material ${late.length === 1 ? "delivery" : "deliveries"} late`);
  if (!o.tna.length) amber.push("No TNA calendar");
  if (risks.some((r) => r.risk === "AT_RISK") && !overdue.length) amber.push("A TNA step is at risk");
  if (costing !== "Approved") amber.push(`Costing: ${costing.toLowerCase()}`);
  const made = (input.production ?? []).filter((p) => p.orderId === o.id), floor = progress(made, o.quantity, now), behind = lateSewing(o, floor);
  if (behind) red.push(behind);
  const failed = failedInspection(input, o.id);
  if (failed) red.push(`${pretty(failed.stage).toLowerCase()} inspection failed`.replace(/^./, (x) => x.toUpperCase()));
  if ((input.lcs ?? []).some((l) => l.orderId === o.id && l.status === "OPEN" && o.shipmentDate > l.latestShipment)) red.push("Ship date is after the LC latest shipment date");
  const next = o.tna.filter((a) => a.status !== "DONE").sort((a, b) => +a.planned - +b.planned || a.seq - b.seq)[0];
  return { order: o, light: red.length ? "RED" : amber.length ? "AMBER" : "GREEN", reasons: [...red, ...amber], daysLeft, tnaPct: pct(o.tna.filter((a) => a.status === "DONE").length, o.tna.length),
    materialPct: books.length ? Math.round((books.reduce((a, b) => a + received(b), 0) / books.length) * 100) : null, sewnPct: made.length ? floor.pct("sewn") : null, margin: m ? m.marginPct : null, targetMargin: Number.isFinite(target) && target > 0 ? target : null, next: next?.name ?? "", nextDate: next?.planned ?? null, pp: pp ? pretty(pp.status) : "None", costing };
}

export function control(input: Input, now: Date) {
  const open = input.orders.filter((o) => isOpen(o.status)), byId = new Map(input.orders.map((o) => [o.id, o]));
  const rank = { RED: 0, AMBER: 1, GREEN: 2 };
  const orders = open.map((o) => health(o, input, now)).sort((a, b) => rank[a.light] - rank[b.light] || a.daysLeft - b.daysLeft);
  const actions: Action[] = [];
  for (const o of open) {
    for (const a of o.tna) {
      const r = riskOf(a, o.tna, now);
      if (r.risk === "OVERDUE" || r.risk === "DUE_SOON" || (r.risk === "AT_RISK" && a.planned <= addDays(now, 14))) actions.push({ level: r.risk === "OVERDUE" ? "HIGH" : r.risk === "AT_RISK" ? "MEDIUM" : "LOW", area: "TNA", ref: o.internalNo, text: `${a.name}: ${r.why.toLowerCase()}`, due: a.planned, href: `/tna/${o.id}`, quick: a.id && (a.dependsOn == null || o.tna.every((x) => x.seq !== a.dependsOn || x.status === "DONE")) ? { kind: "tna", id: a.id, label: "Mark done" } : undefined, email: r.risk === "OVERDUE" && diffDays(o.shipmentDate, now) <= 45 ? mail("delay", o.id) : undefined });
    }
    const d = diffDays(o.shipmentDate, now);
    if (d <= 14) actions.push({ level: d < 0 ? "HIGH" : "MEDIUM", area: "Shipment", ref: o.internalNo, text: d < 0 ? `Shipment date passed ${days(-d)} ago` : `Ships in ${days(d)}`, due: o.shipmentDate, href: `/orders/${o.id}`, email: mail(d < 0 ? "extension" : "shipment", o.id) });
    if (!input.bookings.some((b) => b.orderId === o.id && b.status !== "CANCELLED") && d <= 90) actions.push({ level: d <= 45 ? "HIGH" : "MEDIUM", area: "Material", ref: o.internalNo, text: "No material booking yet", due: null, href: `/bookings/new?orderId=${o.id}` });
    if (!input.sheets.some((s) => s.orderId === o.id || s.styleNo === o.styleNo)) actions.push({ level: "LOW", area: "Costing", ref: o.internalNo, text: "No costing sheet yet", due: null, href: `/costing?orderId=${o.id}&styleNo=${encodeURIComponent(o.styleNo)}`, quick: { kind: "costing", id: o.id, label: "Create costing" } });
  }
  for (const l of input.lcs ?? []) {
    if (l.status !== "OPEN") continue;
    const o = l.orderId ? byId.get(l.orderId) : undefined, base = { area: "LC" as const, ref: o?.internalNo ?? l.lcNo, href: `/lcs/${l.id}` };
    const shipped = !!o && !isOpen(o.status), toShip = diffDays(l.latestShipment, now), toExpiry = diffDays(l.expiryDate, now);
    if (o && !shipped && o.shipmentDate > l.latestShipment) actions.push({ ...base, level: "HIGH", text: `LC ${l.lcNo}: ship date ${iso(o.shipmentDate)} is after latest shipment ${iso(l.latestShipment)}, amendment needed`, due: l.latestShipment });
    else if (!shipped && toShip <= 21) actions.push({ ...base, level: toShip <= 7 ? "HIGH" : "MEDIUM", text: toShip < 0 ? `LC ${l.lcNo}: latest shipment date passed ${days(-toShip)} ago` : `LC ${l.lcNo}: ${days(toShip)} left to ship`, due: l.latestShipment });
    if (toExpiry <= 21) actions.push({ ...base, level: toExpiry <= 7 ? "HIGH" : "MEDIUM", text: toExpiry < 0 ? `LC ${l.lcNo} expired ${days(-toExpiry)} ago and is still open` : `LC ${l.lcNo} expires in ${days(toExpiry)}`, due: l.expiryDate });
    if (o && !shipped && o.currency === l.currency && Number(l.amount.toString()) < o.quantity * Number(o.unitPrice.toString()) - 0.005) actions.push({ ...base, level: "MEDIUM", text: `LC ${l.lcNo} amount ${l.amount.toString()} ${l.currency} is below the order value`, due: null });
  }
  for (const o of open) {
    const failed = failedInspection(input, o.id);
    if (failed) actions.push({ level: "HIGH", area: "Inspection", ref: o.internalNo, text: `${pretty(failed.stage).toLowerCase()} inspection failed: rework and re-inspect`.replace(/^./, (x) => x.toUpperCase()), due: failed.date, href: `/inspections?orderId=${o.id}` });
  }
  for (const o of open) {
    const made = (input.production ?? []).filter((p) => p.orderId === o.id), floor = progress(made, o.quantity, now), behind = lateSewing(o, floor), base = { area: "Production" as const, ref: o.internalNo, href: `/production?orderId=${o.id}` };
    if (behind) actions.push({ ...base, level: "HIGH", text: behind, due: floor.finish });
    if (o.status === "IN_PRODUCTION" && floor.total.packed < o.quantity && (!floor.last || diffDays(now, floor.last) >= 3)) actions.push({ ...base, level: "MEDIUM", text: floor.last ? `No production figures for ${days(diffDays(now, floor.last))}` : "In production, but no figures entered yet", due: floor.last });
  }
  for (const s of input.samples) {
    if (s.status === "REJECTED" && input.samples.some((x) => x.orderId === s.orderId && x.type === s.type && x.revision > s.revision)) continue;
    const o = s.orderId ? byId.get(s.orderId) : undefined;
    if (s.orderId && (!o || !isOpen(o.status))) continue;
    const ref = o?.internalNo ?? s.styleNo, base = { area: "Sample" as const, ref, href: `/samples/${s.id}` };
    if (["REQUESTED", "IN_PROGRESS"].includes(s.status) && s.requiredDate && s.requiredDate <= addDays(now, 5)) actions.push({ ...base, quick: { kind: "sample", id: s.id, label: "Mark submitted" }, level: s.requiredDate < now ? "HIGH" : "MEDIUM", text: `${pretty(s.type)} sample ${s.requiredDate < now ? "overdue" : "due soon"}`, due: s.requiredDate });
    if (s.status === "REJECTED") actions.push({ ...base, level: "HIGH", text: `${pretty(s.type)} sample rejected: resubmit`, due: s.requiredDate });
    if (s.status === "SUBMITTED") { const w = s.submittedDate ? diffDays(now, s.submittedDate) : 0; if (w >= 4) actions.push({ ...base, level: w >= 10 ? "HIGH" : "MEDIUM", text: `${pretty(s.type)} sample waiting ${days(w)} for buyer approval`, due: s.submittedDate, email: o ? mail("sample-followup", o.id, s.type) : undefined }); }
  }
  for (const b of input.bookings) {
    const o = byId.get(b.orderId);
    if (!o || !isOpen(o.status) || ["IN_HOUSE", "CANCELLED"].includes(b.status)) continue;
    if (b.expectedDate && b.expectedDate < now) actions.push({ level: "HIGH", area: "Material", ref: o.internalNo, text: `${b.item}: delivery ${days(diffDays(now, b.expectedDate))} late`, due: b.expectedDate, href: `/bookings/${b.id}` });
    else if (b.status === "REQUISITION") actions.push({ level: "MEDIUM", area: "Material", ref: o.internalNo, text: `${b.item}: requisition not yet booked`, due: b.expectedDate, href: `/bookings/${b.id}` });
  }
  for (const o of open) for (const x of priceOverruns(o, input)) actions.push({ level: x.after != null && x.after < 0 ? "HIGH" : "MEDIUM", area: "Costing", ref: o.internalNo, text: `${x.item} booked at ${x.booked} ${x.currency}, costed at ${x.costed} (+${Math.round((x.booked / x.costed - 1) * 1000) / 10}%)${x.before != null && x.after != null ? `: margin ${x.before}% to ${x.after}%` : ""}`, due: null, href: `/bookings/${x.id}` });
  for (const s of input.sheets) for (const v of s.versions) if (v.status === "SUBMITTED") actions.push({ level: "MEDIUM", area: "Costing", ref: s.styleNo, text: `Version ${v.versionNo} waiting for approval`, due: null, href: `/costing/${s.id}?v=${v.versionNo}` });
  for (const p of input.packs) actions.push({ level: "LOW", area: "Tech pack", ref: p.styleNo, text: `Version ${p.versionNo} waiting for review`, due: null, href: `/versions/${p.id}` });
  if (input.techPacks) actions.push(...techPackActions(open, input.techPacks, now));
  for (const r of input.reminders) if (r.due <= addDays(now, 3)) actions.push({ level: r.due < now ? "HIGH" : "MEDIUM", area: "Reminder", ref: "", text: r.title, due: r.due, href: "/notifications", quick: { kind: "reminder", id: r.id, label: "Done" } });
  const lr = { HIGH: 0, MEDIUM: 1, LOW: 2 };
  actions.sort((a, b) => lr[a.level] - lr[b.level] || +(a.due ?? addDays(now, 999)) - +(b.due ?? addDays(now, 999)));

  const done = input.orders.flatMap((o) => o.tna).filter((a) => a.status === "DONE" && a.actual && !a.notes?.includes(UNDATED));
  const shipped = input.orders.filter((o) => o.shippedDate);
  const decided = input.samples.filter((s) => s.status === "APPROVED" || s.status === "REJECTED");
  const openBooks = input.bookings.filter((b) => b.status !== "CANCELLED" && open.some((o) => o.id === b.orderId));
  const kpi = {
    openOrders: open.length, openPieces: open.reduce((a, o) => a + o.quantity, 0),
    ship30: open.filter((o) => diffDays(o.shipmentDate, now) <= 30).length,
    red: orders.filter((o) => o.light === "RED").length, amber: orders.filter((o) => o.light === "AMBER").length, green: orders.filter((o) => o.light === "GREEN").length,
    overdue: open.reduce((a, o) => a + o.tna.filter((t) => t.status !== "DONE" && t.planned < now).length, 0),
    tnaOnTime: pct(done.filter((a) => a.actual! <= a.planned).length, done.length),
    shipOnTime: pct(shipped.filter((o) => o.shippedDate! <= o.shipmentDate).length, shipped.length),
    sampleFirstPass: pct(decided.filter((s) => s.status === "APPROVED" && s.revision === 1).length, decided.length),
    materialIn: openBooks.length ? Math.round((openBooks.reduce((a, b) => a + received(b), 0) / openBooks.length) * 100) : null,
    awaitingBuyer: input.samples.filter((s) => s.status === "SUBMITTED").length,
    awaitingApproval: input.sheets.reduce((a, s) => a + s.versions.filter((v) => v.status === "SUBMITTED").length, 0),
    packsInReview: input.packs.length,
  };
  // Pieces leaving in each of the next 12 weeks; anything already late is collected in the first bar.
  const weeks = Array.from({ length: 12 }, (_, i) => ({ label: iso(addDays(now, i * 7)).slice(5), value: 0 }));
  for (const o of open) { const w = Math.max(0, Math.floor(diffDays(o.shipmentDate, now) / 7)); if (w < 12) weeks[w].value += o.quantity; }
  return { orders, actions, kpi, weeks };
}

export type Event = { date: string; kind: "Ship" | "TNA" | "Sample" | "Material" | "Reminder"; ref: string; text: string; href: string };
/** Everything with a date in the coming days, oldest first. Overdue items live in the action list instead. */
export function upcoming(input: Input, now: Date, span = 14): Event[] {
  const end = addDays(now, span - 1), within = (d: D): d is Date => !!d && d >= now && d <= end;
  const open = new Map(input.orders.filter((o) => isOpen(o.status)).map((o) => [o.id, o])), out: Event[] = [];
  const add = (d: Date, kind: Event["kind"], ref: string, text: string, href: string) => out.push({ date: iso(d), kind, ref, text, href });
  for (const o of open.values()) {
    if (within(o.shipmentDate)) add(o.shipmentDate, "Ship", o.internalNo, `${o.quantity.toLocaleString("en-US")} pcs to ${o.buyer.name}`, `/orders/${o.id}`);
    for (const a of o.tna) if (a.status !== "DONE" && within(a.planned) && !/^(shipment date)$/i.test(a.name)) add(a.planned, "TNA", o.internalNo, a.name, `/tna/${o.id}`);
  }
  for (const s of input.samples) if (["REQUESTED", "IN_PROGRESS"].includes(s.status) && within(s.requiredDate) && (!s.orderId || open.has(s.orderId))) add(s.requiredDate, "Sample", (s.orderId && open.get(s.orderId)?.internalNo) || s.styleNo, `${pretty(s.type)} sample due`, `/samples/${s.id}`);
  for (const b of input.bookings) if (!["IN_HOUSE", "CANCELLED"].includes(b.status) && within(b.expectedDate) && open.has(b.orderId)) add(b.expectedDate, "Material", open.get(b.orderId)!.internalNo, `${b.item} due in-house`, `/bookings/${b.id}`);
  for (const r of input.reminders) if (within(r.due)) add(r.due, "Reminder", "", r.title, "/notifications");
  const rank = { Ship: 0, Sample: 1, Material: 2, TNA: 3, Reminder: 4 };
  return out.sort((a, b) => a.date.localeCompare(b.date) || rank[a.kind] - rank[b.kind]);
}
