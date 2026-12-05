import { describe, expect, it } from "vitest";
import { materialStatus, planOrder, requisitions, type OrderState } from "@/lib/rules";
import { progress } from "@/lib/production";
import { blankCost } from "@/lib/costing";
import { generate, STANDARD_TNA } from "@/lib/tna";
import { addDays } from "@/lib/dates";

const now = new Date("2026-12-05T00:00:00Z"); // a Saturday
const order = (o: Partial<OrderState> = {}): OrderState => ({ id: "o", styleNo: "S", status: "CONFIRMED", quantity: 1200, shipmentDate: addDays(now, 90), shippedDate: null, merchandiserId: null, tna: [], samples: [], bookings: [], production: [], costing: null, ...o });
const day = (n: number, o: object) => ({ orderId: "o", date: addDays(now, n), cut: 0, sewn: 0, finished: 0, packed: 0, rejected: 0, ...o });
const costing = () => { const data = blankCost("USD"); data.fabrics[0] = { ...data.fabrics[0], composition: "100% cotton", gsm: "180", consumption: "3", wastagePct: "10", unit: "kg" }; data.trims = [{ name: "Carton", consumption: "1", basis: "DOZEN", unit: "pcs", wastagePct: "3", price: "", currency: "" }, { name: "Button", consumption: "", basis: "PIECE", unit: "pcs", wastagePct: "2", price: "", currency: "" }]; return { versionNo: 2, data }; };
const booking = (o: object = {}) => ({ id: "b", materialType: "FABRIC", status: "REQUISITION", requiredQty: "100", bookedQty: "0", receivedQty: "0", bookingDate: null, ...o });
const sample = (o: object = {}) => ({ id: "s", type: "FIT", status: "REJECTED", revision: 1, styleNo: "S", ownerId: null, submittedDate: null, decisionDate: null, ...o });

describe("requisitions", () => {
  it("multiplies costed consumption by quantity and skips incomplete lines", () => {
    const r = requisitions(costing(), 1200);
    expect(r.map((x) => [x.materialType, x.requiredQty, x.unit])).toEqual([["FABRIC", "330", "kg"], ["PACKAGING", "103", "pcs"]]);
    expect(r[0].item).toContain("180 GSM");
  });
});

describe("automation rules", () => {
  it("moves material status forward only", () => {
    expect(materialStatus(booking({ bookedQty: "100" }))).toBe("BOOKED");
    expect(materialStatus(booking({ receivedQty: "40" }))).toBe("PARTIAL");
    expect(materialStatus(booking({ receivedQty: "100" }))).toBe("IN_HOUSE");
    expect(materialStatus(booking({ status: "IN_HOUSE" }))).toBe("IN_HOUSE");
  });
  it("plans samples and requisitions once for a confirmed order", () => {
    const p = planOrder(order({ costing: costing() }), undefined, new Set(), now);
    expect(p.newSamples.map((s) => s.type)).toEqual(["PROTO", "FIT", "SIZE_SET", "PP", "TOP"]);
    expect(p.newBookings).toHaveLength(2);
    const again = planOrder(order({ costing: costing() }), undefined, new Set(["auto.samples:o", "auto.bookings:o"]), now);
    expect([again.newSamples.length, again.newBookings.length]).toEqual([0, 0]);
  });
  it("leaves unconfirmed orders and switched-off rules alone", () => {
    expect(planOrder(order({ status: "NEW", costing: costing() }), undefined, new Set(), now).newSamples).toEqual([]);
    expect(planOrder(order({ costing: costing() }), { samples: false, bookings: false, tna: false }, new Set(), now)).toMatchObject({ calendar: false, newSamples: [], newBookings: [] });
  });
  it("does not invent overdue samples for a late order", () => expect(planOrder(order({ shipmentDate: addDays(now, 40) }), undefined, new Set(), now).newSamples.map((s) => s.type)).toEqual(["PP", "TOP"]));
  it("requests the next revision of a rejected sample once", () => {
    expect(planOrder(order({ samples: [sample()] }), undefined, new Set(), now).newSamples[0]).toMatchObject({ type: "FIT", revision: 2 });
    expect(planOrder(order({ samples: [sample(), sample({ id: "t", status: "REQUESTED", revision: 2 })] }), undefined, new Set(), now).newSamples).toEqual([]);
  });
  it("ticks floor steps and moves the order into production", () => {
    const tna = generate(STANDARD_TNA, addDays(now, 20)).map((a) => ({ ...a, id: String(a.seq), notes: "", status: a.name === "Fabric in-house" ? "DONE" : "PENDING" }));
    const p = planOrder(order({ tna, production: [day(-1, { cut: 500, sewn: 100 })] }), undefined, new Set(), now);
    expect(p.status).toBe("IN_PRODUCTION");
    expect(p.ticks.map((d) => tna.find((t) => t.seq === d.seq)!.name)).toEqual(expect.arrayContaining(["Cutting start", "Sewing start"]));
  });
  it("marks an order shipped once a ship date is entered", () => expect(planOrder(order({ shippedDate: now }), undefined, new Set(), now).status).toBe("SHIPPED"));
});

describe("production forecast", () => {
  it("needs two days of figures and skips Fridays", () => {
    expect(progress([day(-1, { sewn: 100 })], 1200, now).finish).toBeNull();
    const p = progress([day(-2, { sewn: 100 }), day(-1, { sewn: 100 })], 1200, now);
    expect(p.perDay).toBe(100);
    // 1000 pieces left: 10 working days after Sat 5 Dec, skipping Fri 11 Dec
    expect(p.finish?.toISOString().slice(0, 10)).toBe("2026-12-16");
  });
});
