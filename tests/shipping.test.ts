import { describe, expect, it } from "vitest";
import { judge, plan } from "@/lib/aql";
import { pack, readCarton } from "@/lib/packing";
import { control, type Input } from "@/lib/control";
import { completable } from "@/lib/tna-facts";
import { addDays } from "@/lib/dates";

const now = new Date("2026-12-06T00:00:00Z");

describe("AQL", () => {
  it("reads the level II plan at the band edges", () => {
    expect(plan(500, "2.5")).toEqual({ sampleSize: 50, majorAccept: 3, minorAccept: 5 });
    expect(plan(501, "2.5")).toEqual({ sampleSize: 80, majorAccept: 5, minorAccept: 7 });
    expect(plan(6000, "1.5")).toEqual({ sampleSize: 200, majorAccept: 7, minorAccept: 14 });
    expect(plan(35000, "2.5")).toEqual({ sampleSize: 315, majorAccept: 14, minorAccept: 21 });
  });
  it("does not guess outside the built-in range", () => expect([plan(150, "2.5"), plan(35001, "2.5"), plan(0, "2.5")]).toEqual([null, null, null]));
  it("fails on one critical defect or one over the accept number", () => {
    const base = { critical: 0, major: 5, minor: 7, majorAccept: 5, minorAccept: 7 };
    expect([judge(base), judge({ ...base, major: 6 }), judge({ ...base, critical: 1 })]).toEqual(["PASS", "FAIL", "FAIL"]);
  });
});

describe("packing", () => {
  const c = readCarton({ perCarton: "24", length: "60", width: "40", height: "30", net: "6", gross: "7.5" });
  it("numbers cartons and totals CBM", () => {
    const p = pack([{ color: "Navy", sizes: [{ size: "M", qty: 100 }, { size: "L", qty: 48 }, { size: "XL", qty: 0 }] }], c);
    expect(p.lines.map((l) => [l.from, l.to, l.loose])).toEqual([[1, 5, 4], [6, 7, 0]]);
    expect([p.cartons, p.pieces, p.cbm, p.grossKg, p.partCartons]).toEqual([7, 148, "0.504", "52.5", 1]);
  });
  it("refuses missing carton figures", () => expect(() => readCarton({ perCarton: "24" })).toThrow(/length/));
});

describe("LC and inspection flags", () => {
  const order = { id: "o", internalNo: "A", buyerPo: "P", styleNo: "S", status: "CONFIRMED", quantity: 1000, currency: "USD", unitPrice: "5", shipmentDate: addDays(now, 40), shippedDate: null, merchandiserId: null, buyerId: "b", buyer: { name: "B" }, tna: [] };
  const input: Input = { orders: [order], samples: [], bookings: [], sheets: [], packs: [], reminders: [], lcs: [{ id: "l", lcNo: "LC1", orderId: "o", currency: "USD", amount: "4000", latestShipment: addDays(now, 30), expiryDate: addDays(now, 45), status: "OPEN" }], inspections: [{ orderId: "o", stage: "FINAL", result: "FAIL", date: addDays(now, -1) }] };
  it("flags a ship date past the LC, a short amount and a failed inspection", () => {
    const c = control(input, now);
    expect(c.actions.filter((a) => a.area === "LC").map((a) => a.text).join()).toMatch(/amendment needed.*below the order value/);
    expect(c.actions.some((a) => a.area === "Inspection" && a.level === "HIGH")).toBe(true);
    expect(c.orders[0].light).toBe("RED");
  });
  it("clears a failure after a later pass", () => expect(control({ ...input, inspections: [...input.inspections!, { orderId: "o", stage: "FINAL", result: "PASS", date: now }] }, now).actions.some((a) => a.area === "Inspection")).toBe(false));
  it("ticks final inspection only after a pass", () => {
    const step = [{ seq: 1, name: "Final inspection", dependsOn: null, status: "PENDING" }], base = { status: "CONFIRMED", shippedDate: null, samples: [], bookings: [] };
    expect(completable(step, { ...base, inspections: [{ stage: "FINAL", result: "FAIL", date: now }] }, now)).toEqual([]);
    expect(completable(step, { ...base, inspections: [{ stage: "FINAL", result: "PASS", date: now }] }, now)).toHaveLength(1);
  });
});

import { blankCost, computeCost, marginAt, scenarios } from "@/lib/costing";
describe("costing checks", () => {
  const data = blankCost("USD");
  data.fabrics[0] = { ...data.fabrics[0], consumption: "12", basis: "DOZEN", unit: "kg", wastagePct: "0", price: "5", currency: "USD" };
  data.cm = [{ name: "CM", amount: "12", basis: "DOZEN", currency: "USD" }];
  data.commercial = [{ name: "Commission", type: "PCT_FOB", value: "5", basis: "PIECE", currency: "USD" }];
  data.profitPct = "10";
  const r = computeCost(data, "USD");
  it("computes margin at an order price", () => {
    // cost per piece 5 + 1 = 6; at price 8: 8 - 6 - 0.4 = 1.6 -> 20%
    expect(marginAt(data, r, "8")).toEqual({ profit: "1.6000", marginPct: 20 });
    expect(marginAt(data, r, "6")!.marginPct).toBeLessThan(0);
    expect(marginAt(data, r, "abc")).toBeNull();
  });
  it("builds scenarios from the same engine", () => {
    const s = scenarios(data, "USD")!;
    expect(s.profits[0].fob).not.toBe(s.profits[4].fob);
    expect(Number(s.moves[0].change)).toBeGreaterThan(0);
    expect(Number(s.moves[1].change)).toBeLessThan(0);
  });
  it("gives no scenarios for an incomplete costing", () => expect(scenarios(blankCost("USD"), "USD")).toBeNull());
});

import { consumptionOf } from "@/lib/costing";
import { buyerQuote } from "@/lib/quote";
import { priceOverruns, type COrder, type Input as CInput } from "@/lib/control";
describe("costing extras", () => {
  const data = blankCost("USD");
  data.fabrics[0] = { ...data.fabrics[0], name: "Jersey", consumption: "12", basis: "DOZEN", unit: "kg", wastagePct: "0", price: "5", currency: "USD" };
  data.cm = [{ name: "CM", amount: "12", basis: "DOZEN", currency: "USD" }];
  data.profitPct = "10"; data.proposedFob = "8";
  const result = computeCost(data, "USD");
  const order = { id: "o", internalNo: "A", buyerPo: "P", styleNo: "S", status: "CONFIRMED", quantity: 100, currency: "USD", unitPrice: "8", shipmentDate: new Date("2027-03-01T00:00:00Z"), shippedDate: null, merchandiserId: null, buyerId: "b", buyer: { name: "B" }, tna: [] } as COrder;
  const input = (price: string): CInput => ({ orders: [order], samples: [], packs: [], reminders: [], sheets: [{ id: "s", orderId: "o", styleNo: "S", currency: "USD", versions: [{ versionNo: 1, status: "APPROVED", data, result }] }], bookings: [{ id: "k", orderId: "o", item: "Jersey, 100% cotton", materialType: "FABRIC", status: "BOOKED", requiredQty: "1", receivedQty: "0", unit: "kg", expectedDate: null, price, currency: "USD" }] });
  it("reads per-dozen and per-piece consumption", () => {
    expect(consumptionOf([{ label: "Per dozen", value: "12.5 kg" }])).toEqual({ consumption: "12.5", unit: "kg", basis: "DOZEN" });
    expect(consumptionOf([{ label: "Per piece", value: "1.2 m" }, { label: "Per piece", value: "1.3 yd" }])?.unit).toBe("m");
    expect(consumptionOf([{ label: "Weight", value: "3 kg" }])).toBeNull();
  });
  it("shows the buyer only price and specification", () => {
    const q = buyerQuote({ styleNo: "S", buyer: "B", productType: "KNIT", currency: "USD", status: "DRAFT", versionNo: 1, data, fob: "8", order: null, company: "Acme", validUntil: "", leadTime: "", terms: "", note: "" });
    const text = JSON.stringify(q);
    expect(text).toContain("8 USD");
    expect(text).toContain("DRAFT");
    expect(text).not.toMatch(/profit|wastage|"CM"/i);
    expect(() => buyerQuote({ styleNo: "S", buyer: "", productType: "KNIT", currency: "USD", status: "APPROVED", versionNo: 1, data, fob: null, company: "", validUntil: "", leadTime: "", terms: "", note: "" })).toThrow(/proposed FOB/);
  });
  it("finds a booked price above the costing and its margin effect", () => {
    const x = priceOverruns(order, input("6"))[0];
    // price 5 -> 6 adds 1 per piece (12 kg per dozen = 1 kg per piece): margin falls from 25% to 12.5%
    expect([x.costed, x.booked, x.before, x.after]).toEqual([5, 6, 25, 12.5]);
    expect(priceOverruns(order, input("5"))).toEqual([]);
  });
});

import { parseCostRows } from "@/lib/costing-import";
describe("costing spreadsheet", () => {
  it("reads lines and reports problems", () => {
    const ok = parseCostRows([["Section", "Name"], ["Fabric", "Jersey", "12", "Dozen", "kg", "5", "5.5", "USD"], ["CM", "Sewing", "9", "dozen"]], "USD");
    expect(ok.errors).toEqual([]);
    expect(ok.lines.fabrics[0]).toMatchObject({ name: "Jersey", consumption: "12", basis: "DOZEN", price: "5.5" });
    expect(ok.lines.cm[0]).toMatchObject({ amount: "9", currency: "USD" });
    const bad = parseCostRows([["Wool", "x"], ["Trim", "Label", "abc"]], "USD");
    expect(bad.errors).toHaveLength(2);
  });
});

import { matchPack, measurementSheet, techPackActions, type TP, type TOrder } from "@/lib/techpack-rules";
describe("tech pack rules", () => {
  const now = new Date("2027-01-10T00:00:00Z"), day = (n: number) => new Date(now.getTime() + n * 86400000);
  const o = (id: string, style: string, ship = 30, extra: Partial<TOrder> = {}): TOrder => ({ id, internalNo: id, styleNo: style, status: "CONFIRMED", shipmentDate: day(ship), buyer: { name: "Maple" }, ...extra });
  const tp = (x: Partial<TP> = {}): TP => ({ id: "v1", techPackId: "t1", buyer: "maple", styleNo: "st-1", latestNo: 1, latestStatus: "APPROVED", approvedNo: 1, pending: 0, open: 0, unanswered: 0, ...x });
  it("matches by link, or by a single style and buyer match", () => {
    expect(matchPack(o("A", "ST-1"), [tp()])?.techPackId).toBe("t1");
    expect(matchPack(o("A", "ST-1"), [tp(), tp({ techPackId: "t2" })])).toBeNull();
    expect(matchPack(o("A", "OTHER", 30, { techPackId: "t2" }), [tp({ techPackId: "t2" })])?.techPackId).toBe("t2");
  });
  it("flags missing, unapproved, newer-than-approved and unanswered", () => {
    expect(techPackActions([o("A", "NONE", 20)], [tp()], now)[0]).toMatchObject({ level: "HIGH" });
    expect(techPackActions([o("A", "NONE", 40)], [tp()], now)[0]).toMatchObject({ level: "MEDIUM" });
    expect(techPackActions([o("A", "ST-1", 90)], [tp({ approvedNo: null, latestStatus: "REVIEW", pending: 4 })], now)[0].text).toMatch(/not approved/);
    expect(techPackActions([o("A", "ST-1")], [tp({ latestNo: 3, approvedNo: 2 })], now)[0].text).toMatch(/v3 came after approved v2/);
    expect(techPackActions([o("A", "ST-1")], [tp({ unanswered: 2 })], now)[0].text).toMatch(/2 buyer questions/);
    expect(techPackActions([o("A", "ST-1", 30, { status: "SHIPPED" })], [], now)).toEqual([]);
    expect(techPackActions([o("A", "ST-1")], [tp()], now)).toEqual([]);
  });
  it("builds a size grid without inventing values", () => {
    const m = (label: string, size: string, value: string) => ({ label, key: label, size, value, unit: "cm", tolPlus: "1", tolMinus: "1" });
    const s = measurementSheet([m("Chest", "L", "56"), m("Chest", "M", "54"), m("Length", "M", "70")]);
    expect(s.columns).toEqual(["Point of measure", "Unit", "Tolerance", "M", "L"]);
    expect(s.rows).toEqual([["Chest", "cm", "+1 / -1", "54", "56"], ["Length", "cm", "+1 / -1", "70", ""]]);
  });
});

import { bomRequisitions } from "@/lib/rules";
describe("requisitions from tech pack BOM", () => {
  it("drafts complete lines only", () => {
    const l = (item: string, consumption: string | null, wastagePct: string | null, category = "FABRIC", unit = "kg") => ({ item, category, consumption, wastagePct, unit, color: "" });
    const r = bomRequisitions({ versionNo: 2, lines: [l("Jersey", "0.25", "5"), l("Label", "1", null, "TRIM", "pcs"), l("Poly", "1", "0", "PACKAGING", "pcs"), l("Zip", null, "3", "ACCESSORY", "pcs")] }, 1000);
    expect(r.map((x) => [x.item, x.materialType, x.requiredQty])).toEqual([["Jersey", "FABRIC", "262.5"], ["Poly", "PACKAGING", "1000"]]);
  });
});

import { TEMPLATES, TEMPLATE_GROUPS } from "@/lib/emails";
describe("email templates", () => {
  it("has unique ids, every template in a group, and no Bangla", () => {
    const ids = TEMPLATES.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    const grouped = TEMPLATE_GROUPS.flatMap(([, g]) => g);
    expect(grouped.filter((g) => !ids.includes(g))).toEqual([]);
    expect(ids.filter((i) => !grouped.includes(i))).toEqual([]);
    expect(new Set(grouped).size).toBe(grouped.length);
    for (const t of TEMPLATES) expect(t.subject + t.body).not.toMatch(/[ঀ-৿]/);
  });
});
