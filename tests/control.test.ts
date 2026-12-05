import { describe, expect, it } from "vitest";
import { control, type COrder, type Input } from "@/lib/control";
import { completable, type Facts } from "@/lib/tna-facts";
import { generate, STANDARD_TNA } from "@/lib/tna";
import { addDays } from "@/lib/dates";
import { fillTemplate } from "@/lib/emails";

const now = new Date("2026-12-05T00:00:00Z");
const order = (o: Partial<COrder> = {}): COrder => ({ id: "o1", internalNo: "A-1", buyerPo: "P1", styleNo: "S1", status: "CONFIRMED", quantity: 1000, currency: "USD", unitPrice: "5", shipmentDate: addDays(now, 120), shippedDate: null, merchandiserId: null, buyerId: "b", buyer: { name: "B" }, tna: [], ...o });
const input = (o: Partial<Input> = {}): Input => ({ orders: [order()], samples: [], bookings: [], sheets: [], packs: [], reminders: [], ...o });
const tna = (shipment: Date) => generate(STANDARD_TNA, shipment).map((a) => ({ ...a, actual: null, status: "PENDING" }));
const facts = (f: Partial<Facts> = {}): Facts => ({ status: "NEW", shippedDate: null, samples: [], bookings: [], ...f });

describe("TNA automation", () => {
  const steps = tna(addDays(now, 90));
  const names = (f: Facts) => completable(steps, f, now).map((d) => steps.find((s) => s.seq === d.seq)!.name);
  it("ticks nothing without evidence", () => expect(names(facts())).toEqual([]));
  it("follows the dependency chain", () => {
    const bookings = ["YARN", "FABRIC"].map((materialType) => ({ materialType, status: "IN_HOUSE", bookingDate: addDays(now, -3) }));
    expect(names(facts({ status: "CONFIRMED", bookings }))).toEqual(["Order confirmation", "Yarn booking", "Fabric booking", "Fabric in-house"]);
    expect(names(facts({ bookings }))).toEqual([]);
  });
  it("waits until every matching booking is booked", () => expect(names(facts({ status: "CONFIRMED", bookings: [{ materialType: "YARN", status: "BOOKED", bookingDate: null }, { materialType: "YARN", status: "REQUISITION", bookingDate: null }] }))).toEqual(["Order confirmation"]));
  it("leaves a step that a person reopened", () => expect(completable([{ seq: 1, name: "Order confirmation", dependsOn: null, status: "PENDING", notes: "Reopened manually" }], facts({ status: "CONFIRMED" }), now)).toEqual([]));
  it("reads sample steps in custom templates", () => {
    const s = [{ seq: 1, name: "PP sample approval", dependsOn: null, status: "PENDING" }];
    expect(completable(s, facts({ samples: [{ type: "PP", status: "SUBMITTED", submittedDate: now, decisionDate: null }] }), now)).toEqual([]);
    expect(completable(s, facts({ samples: [{ type: "PP", status: "APPROVED", submittedDate: null, decisionDate: addDays(now, -2) }] }), now)[0].date).toEqual(addDays(now, -2));
  });
});

describe("control tower", () => {
  it("is red when the ship date is close and there is no fabric", () => {
    const c = control(input({ orders: [order({ shipmentDate: addDays(now, 20) })] }), now);
    expect(c.orders[0].light).toBe("RED");
    expect(c.orders[0].reasons.join()).toMatch(/fabric/i);
    expect(c.kpi.ship30).toBe(1);
  });
  it("is green only with booked material, approved costing and a calendar on time", () => {
    const t = tna(addDays(now, 120));
    const c = control(input({ orders: [order({ tna: t })], bookings: [{ id: "k", orderId: "o1", item: "Jersey", materialType: "FABRIC", status: "BOOKED", requiredQty: "10", receivedQty: "0", unit: "kg", expectedDate: addDays(now, 30) }], sheets: [{ id: "s", orderId: "o1", styleNo: "S1", versions: [{ versionNo: 1, status: "APPROVED" }] }] }), now);
    expect(c.orders[0].reasons).toEqual([]);
    expect(c.orders[0].light).toBe("GREEN");
  });
  it("lists late material and a sample waiting on the buyer, highest priority first", () => {
    const c = control(input({ bookings: [{ id: "k", orderId: "o1", item: "Zipper", materialType: "TRIM", status: "BOOKED", requiredQty: "10", receivedQty: "0", unit: "pc", expectedDate: addDays(now, -2) }], samples: [{ id: "m", orderId: "o1", styleNo: "S1", type: "PP", status: "SUBMITTED", requiredDate: null, submittedDate: addDays(now, -5), revision: 1 }] }), now);
    expect(c.actions[0].text).toMatch(/Zipper.*2 days late/);
    expect(c.actions.find((a) => a.area === "Sample")?.email).toContain("sample-followup");
  });
  it("ignores shipped orders and shows dashes rather than invented rates", () => {
    const c = control(input({ orders: [order({ status: "CLOSED" })] }), now);
    expect([c.orders.length, c.actions.length, c.kpi.tnaOnTime, c.kpi.shipOnTime]).toEqual([0, 0, null, null]);
  });
  it("fills only known email placeholders", () => expect(fillTemplate("[Sample type] / [style no] / [date] [sample type]", { "Sample type": "PP", "style no": "S1" })).toBe("PP / S1 / [date] PP"));
});
