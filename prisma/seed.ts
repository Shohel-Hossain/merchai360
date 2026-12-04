import "dotenv/config";
import { createHash } from "node:crypto";
import bcrypt from "bcryptjs";
import { db } from "../src/lib/db";
import { prepareDocument } from "../src/lib/documents";
import { saveExtraction } from "../src/lib/extraction";
import { addDays, iso, today } from "../src/lib/dates";
import { generate, STANDARD_TNA } from "../src/lib/tna";
import { blankCost, blankFabric, computeCost, type CostData } from "../src/lib/costing";
import { demoPack } from "../scripts/demo-content";

export const DEMO_PASSWORD = "Demo-Pass-2026!";

async function main() {
  if (process.env.NODE_ENV === "production" && process.env.ALLOW_DEMO_SEED !== "1")
    throw new Error("Refusing to create demo accounts in production. Use scripts/create-admin.ts instead.");
  if (await db.user.findUnique({ where: { email: "admin@demo.merchai360.test" } })) return console.log("Demo data already exists.");
  const org = await db.organization.create({ data: { name: "Demo Knitwear Ltd. (fictional)" } });
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 12);
  const users = [];
  for (const [role, name] of [["ADMIN", "Demo Admin"], ["MANAGER", "Demo Manager"], ["MERCHANDISER", "Demo Merchandiser"], ["VIEWER", "Demo Viewer"]] as const)
    users.push(await db.user.create({ data: { orgId: org.id, role, name, passwordHash, email: `${role.toLowerCase()}@demo.merchai360.test` } }));
  const pack = await db.techPack.create({ data: { orgId: org.id, buyerName: "Nordvik Apparel", styleNumber: "NV-KT-2417", title: "Men's pique polo" } });
  for (const n of [1, 2] as const) {
    const demo = demoPack(n);
    const bytes = new Uint8Array(await demo.pdf());
    const v = await db.techPackVersion.create({ data: {
      techPackId: pack.id, versionNo: n, fileName: `NV-KT-2417-tech-pack-v${n}.pdf`, mimeType: "application/pdf", fileSize: bytes.length,
      fileSha256: createHash("sha256").update(bytes).digest("hex"), fileData: bytes, uploadedById: users[2].id,
    } });
    await saveExtraction(v.id, demo.extraction, await prepareDocument("application/pdf", bytes), "DEMO", "demo-fixture (not AI)");
  }
  await seedModules(org.id, users, pack.id);
  console.log(`Demo data created. Sign in as merchandiser@ / manager@ / admin@demo.merchai360.test, password ${DEMO_PASSWORD}`);
}
/** Fictional demo records for the other modules. Dates are relative to today so alerts stay meaningful. */
async function seedModules(orgId: string, users: { id: string; name: string }[], techPackId: string) {
  const merch = users[2], now = today();
  await db.organization.update({ where: { id: orgId }, data: { settings: { base: "USD", rates: { BDT: "0.0083", EUR: "1.08" }, ratesUpdated: iso(now) } } });
  const buyer = await db.buyer.create({ data: { orgId, name: "Nordvik Apparel", country: "Norway", contactPerson: "Ingrid Solberg (fictional)", email: "ingrid@nordvik.example", productCategories: "Knit polos, tees", requirements: "OEKO-TEX certified fabric; AQL 2.5" } });
  const buyer2 = await db.buyer.create({ data: { orgId, name: "Maple Lane Retail", country: "Canada", contactPerson: "D. Roy (fictional)", email: "buying@maplelane.example", productCategories: "Woven shirts, sweaters" } });
  const mill = await db.supplier.create({ data: { orgId, name: "Padma Knit Fabrics (fictional)", country: "Bangladesh", productCategories: "Knit fabric", leadTimeDays: 25, rating: 4 } });
  const mill2 = await db.supplier.create({ data: { orgId, name: "Delta Textile Mills (fictional)", country: "Bangladesh", productCategories: "Knit fabric", leadTimeDays: 30, rating: 3 } });
  const trims = await db.supplier.create({ data: { orgId, name: "Turag Trims (fictional)", country: "Bangladesh", productCategories: "Labels, buttons", leadTimeDays: 14, rating: 5 } });
  const breakdown = (q: number) => [{ color: "Navy", sizes: ["S", "M", "L", "XL"].map((size, i) => ({ size, qty: (q / 6) * [1, 2, 2, 1][i] })) }];
  const mk = (internalNo: string, buyerId: string, styleNo: string, qty: number, price: string, ship: number, status: "NEW" | "CONFIRMED" | "IN_PRODUCTION" | "SHIPPED", extra: object = {}) =>
    db.order.create({ data: { orgId, buyerId, internalNo, buyerPo: `PO-${internalNo.slice(-4)}`, styleNo, productCategory: "Polo", unitPrice: price, currency: "USD", orderDate: addDays(now, ship - 100), shipmentDate: addDays(now, ship), factory: "Unit 2, Gazipur", merchandiserId: merch.id, status, breakdown: breakdown(qty), quantity: qty, ...extra } });
  const o1 = await mk("DK-2026-1001", buyer.id, "NV-KT-2417", 24000, "5.8500", 40, "IN_PRODUCTION", { techPackId });
  const o2 = await mk("DK-2026-1002", buyer2.id, "ML-WV-0881", 12000, "7.4000", 85, "NEW", { productType: "WOVEN", productCategory: "Shirt" });
  await mk("DK-2026-0990", buyer.id, "NV-KT-2290", 18000, "4.9500", -20, "SHIPPED", { shippedDate: addDays(now, -22) });
  for (const o of [o1, o2]) await db.tnaActivity.createMany({ data: generate(STANDARD_TNA, o.shipmentDate).map((a) => {
    const done = o.id === o1.id && a.planned < addDays(now, -8);
    return { ...a, orgId, orderId: o.id, ownerId: merch.id, status: done ? "DONE" as const : "PENDING" as const, actual: done ? a.planned : null };
  }) });
  await db.sample.createMany({ data: [
    { orgId, orderId: o1.id, styleNo: o1.styleNo, type: "FIT", status: "APPROVED", submittedDate: addDays(now, -45), decisionDate: addDays(now, -40), ownerId: merch.id },
    { orgId, orderId: o1.id, styleNo: o1.styleNo, type: "PP", status: "SUBMITTED", requiredDate: addDays(now, -2), submittedDate: addDays(now, -3), ownerId: merch.id, comments: "Awaiting buyer comments" },
    { orgId, orderId: o2.id, styleNo: o2.styleNo, type: "PROTO", status: "IN_PROGRESS", requiredDate: addDays(now, 6), ownerId: merch.id },
  ] });
  await db.booking.createMany({ data: [
    { orgId, orderId: o1.id, supplierId: mill.id, materialType: "FABRIC", item: "180 GSM single pique", requiredQty: "7182", bookedQty: "7182", receivedQty: "5000", unit: "kg", price: "6.4", currency: "USD", status: "PARTIAL", bookingDate: addDays(now, -40), expectedDate: addDays(now, -1) },
    { orgId, orderId: o1.id, supplierId: trims.id, materialType: "TRIM", item: "Button 18L", requiredQty: "74160", bookedQty: "74160", receivedQty: "74160", unit: "pc", status: "IN_HOUSE" },
    { orgId, orderId: o2.id, materialType: "FABRIC", item: "Poplin 120 GSM", requiredQty: "19500", unit: "m", status: "REQUISITION", expectedDate: addDays(now, 30) },
  ] });
  await db.quotation.createMany({ data: [[mill.id, "6.40", 25], [mill2.id, "6.25", 32]].map(([supplierId, price, lead]) => ({ orgId, supplierId: supplierId as string, item: "180 GSM single pique", materialType: "FABRIC" as const, price: price as string, currency: "USD", unit: "kg", leadTimeDays: lead as number, validUntil: addDays(now, 20) })) });
  const data: CostData = { ...blankCost("USD"),
    fabrics: [{ ...blankFabric(), name: "Single pique 180 GSM", composition: "100% cotton", gsm: "180", consumption: "3.20", unit: "kg", wastagePct: "5", price: "6.40", currency: "USD" }],
    trims: [{ name: "Trims set (fictional)", consumption: "1", basis: "PIECE", unit: "set", wastagePct: "2", price: "0.38", currency: "USD" }],
    cm: [{ name: "Sewing and finishing", amount: "14.40", basis: "DOZEN", currency: "USD" }], embellishment: [{ name: "Embroidery", amount: "200", basis: "DOZEN", currency: "BDT" }],
    commercial: [{ name: "Commercial expenses", type: "PCT_FOB", value: "3", basis: "PIECE", currency: "USD" }, { name: "Freight to port", type: "AMOUNT", value: "0.10", basis: "PIECE", currency: "USD" }],
    rates: [{ currency: "BDT", rate: "0.0083" }], profitPct: "10", proposedFob: "5.85", buyerTarget: "5.70" };
  await db.costSheet.create({ data: { orgId, styleNo: o1.styleNo, buyerName: buyer.name, productType: "KNIT", currency: "USD", orderId: o1.id, versions: { create: { versionNo: 1, label: "Original", status: "SUBMITTED", userName: merch.name, data: data as object, result: computeCost(data, "USD") as object } } } });
  await db.reminder.create({ data: { orgId, userId: merch.id, title: "Follow up on PP sample comments", due: now } });
}

main().finally(() => db.$disconnect());
