import "dotenv/config";
import bcrypt from "bcryptjs";
import { db } from "../src/lib/db";
const { ORG_NAME, ADMIN_EMAIL, ADMIN_PASSWORD, ADMIN_NAME } = process.env;
// --if-empty (used by the Vercel build): only creates the first account, and does nothing otherwise.
if (process.argv.includes("--if-empty") && (!ADMIN_PASSWORD || (await db.organization.count()) > 0)) {
  console.log("First-administrator setup skipped.");
  await db.$disconnect();
  process.exit(0);
}
if (!ORG_NAME || !ADMIN_EMAIL || !ADMIN_PASSWORD || ADMIN_PASSWORD.length < 10) {
  console.error("Set ORG_NAME, ADMIN_EMAIL and ADMIN_PASSWORD (10+ characters).");
  process.exit(1);
}
const org = await db.organization.create({ data: { name: ORG_NAME } });
await db.user.create({ data: { orgId: org.id, email: ADMIN_EMAIL.toLowerCase(), name: ADMIN_NAME || "Administrator", role: "ADMIN", passwordHash: await bcrypt.hash(ADMIN_PASSWORD, 12) } });
console.log("Organization and administrator created.");
await db.$disconnect();
