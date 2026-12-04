import "dotenv/config";
import { createHash } from "node:crypto";
import bcrypt from "bcryptjs";
import { db } from "../src/lib/db";
import { prepareDocument } from "../src/lib/documents";
import { saveExtraction } from "../src/lib/extraction";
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
  console.log(`Demo data created. Sign in as merchandiser@ / manager@ / admin@demo.merchai360.test, password ${DEMO_PASSWORD}`);
}
main().finally(() => db.$disconnect());
