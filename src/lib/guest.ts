import "server-only";
import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { db } from "./db";
import { addDays, today } from "./dates";
import { generate, STANDARD_TNA } from "./tna";

/** Password-free access. Visitors share one separate organization, so they never see any other organization's records.
    Set GUEST_ACCESS=off on the server to close it, including sessions already open. */
export const GUEST_EMAIL = "guest@open.merchai360.invalid";
export const guestEnabled = () => process.env.GUEST_ACCESS !== "off";

export async function ensureGuest() {
  const find = () => db.user.findUnique({ where: { email: GUEST_EMAIL } });
  const existing = await find();
  if (existing) return existing;
  try {
    // One nested write: if two visitors arrive together, the unique email rolls the second one back.
    const org = await db.organization.create({ data: { name: "Open guest workspace", users: { create: { email: GUEST_EMAIL, name: "Guest", role: "MERCHANDISER", passwordHash: await bcrypt.hash(randomBytes(32).toString("hex"), 12) } } }, include: { users: true } });
    await sampleData(org.id, org.users[0].id);
    return org.users[0];
  } catch (e) {
    const other = await find();
    if (other) return other;
    throw e;
  }
}

/** Fictional records so a first visitor does not land on empty screens. */
async function sampleData(orgId: string, userId: string) {
  const now = today();
  const buyer = await db.buyer.create({ data: { orgId, name: "Sample Buyer (fictional)", country: "Norway", email: "buyer@example.com", productCategories: "Knit tees and polos" } });
  await db.supplier.create({ data: { orgId, name: "Sample Knit Mill (fictional)", country: "Bangladesh", productCategories: "Knit fabric", leadTimeDays: 25 } });
  const order = await db.order.create({ data: { orgId, buyerId: buyer.id, internalNo: "SAMPLE-001", buyerPo: "PO-001", styleNo: "TEE-SAMPLE", productCategory: "T-shirt", unitPrice: "4.80", currency: "USD", orderDate: addDays(now, -20), shipmentDate: addDays(now, 80), merchandiserId: userId, status: "CONFIRMED", quantity: 6000, breakdown: [{ color: "Navy", sizes: [{ size: "S", qty: 1000 }, { size: "M", qty: 2000 }, { size: "L", qty: 2000 }, { size: "XL", qty: 1000 }] }] } });
  await db.tnaActivity.createMany({ data: generate(STANDARD_TNA, order.shipmentDate).map((a) => ({ ...a, orgId, orderId: order.id, ownerId: userId })) });
}
