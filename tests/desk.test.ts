import { describe, expect, it } from "vitest";
import { upcoming, type Input } from "@/lib/control";
import { followups, whatsappNumber } from "@/lib/followups";
import { COLUMNS, planImport } from "@/lib/order-import";
import { addDays } from "@/lib/dates";

const now = new Date("2026-12-05T00:00:00Z");
const input: Input = {
  orders: [{ id: "o", internalNo: "A-1", buyerPo: "P1", styleNo: "S1", status: "CONFIRMED", quantity: 100, currency: "USD", unitPrice: "5", shipmentDate: addDays(now, 10), shippedDate: null, merchandiserId: null, buyerId: "b", buyer: { name: "B" }, tna: [] }],
  samples: [{ id: "s", orderId: "o", styleNo: "S1", type: "PP", status: "SUBMITTED", requiredDate: null, submittedDate: addDays(now, -5), revision: 1 }],
  bookings: [{ id: "k", supplierId: "u", orderId: "o", item: "Jersey", materialType: "FABRIC", status: "BOOKED", requiredQty: "50", receivedQty: "0", unit: "kg", expectedDate: addDays(now, -2) }],
  sheets: [], packs: [], reminders: [{ id: "r", title: "Call", due: addDays(now, 30) }],
};
const contact = (id: string) => ({ id, name: id.toUpperCase(), contactPerson: "", email: "", phone: "" });

describe("follow-ups", () => {
  it("writes one message per buyer and supplier from recorded facts", () => {
    const f = followups(input, [contact("b")], [contact("u")], now, "");
    expect(f.map((x) => x.to)).toEqual(["Supplier", "Buyer"]);
    expect(f[0].body).toContain("2 days overdue");
    expect(f[1].body).toContain("PP sample, style S1");
    expect(f[1].body).toContain("[Your name]");
  });
  it("adds a country code only when it is unambiguous", () => {
    expect(whatsappNumber("01712-345678")).toBe("8801712345678");
    expect(whatsappNumber("+45 20 12 34 56, +45 1")).toBe("4520123456");
    expect(whatsappNumber("020 7946 0958")).toBe("");
  });
});

describe("14-day plan", () => {
  it("lists only dated items inside the window", () => expect(upcoming(input, now).map((e) => e.kind)).toEqual(["Ship"]));
});

describe("order import", () => {
  const row = (o: Record<string, string | number> = {}) => { const base: Record<string, string | number> = { "Order no": "X-1", Buyer: "B", "Buyer PO": "P", "Style no": "S", "Product type": "knit", "Unit price": 4.5, Currency: "usd", "Order date": "2026-12-01", "Shipment date": "31/03/2027", Color: "Navy", Size: "M", Quantity: 100, ...o }; return COLUMNS.map((c) => base[c] ?? ""); };
  it("merges rows of one order and reads day-first dates", () => {
    const p = planImport([[...COLUMNS], row(), row({ Size: "L", Quantity: "1,200" })]);
    expect(p.errors).toEqual([]);
    expect([p.orders.length, p.orders[0].quantity, p.orders[0].shipmentDate, p.orders[0].breakdown[0].sizes.length]).toEqual([1, 1300, "2027-03-31", 2]);
  });
  it("holds back the whole order when one row is wrong", () => {
    const p = planImport([[...COLUMNS], row(), row({ Quantity: "abc" }), row({ "Order no": "X-2" })]);
    expect(p.orders.map((o) => o.internalNo)).toEqual(["X-2"]);
    expect(p.errors[0]).toMatch(/Row 3/);
  });
  it("rejects conflicting rows and missing columns", () => {
    expect(planImport([[...COLUMNS], row(), row({ "Unit price": 5 })]).orders).toEqual([]);
    expect(planImport([["Order no"]]).errors[0]).toMatch(/column names/);
  });
});
