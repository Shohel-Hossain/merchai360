import { notFound } from "next/navigation";
import { db } from "./db";
/** Every lookup by id goes through the organization filter, which keeps tenants isolated. */
export async function versionForOrg(id: string, orgId: string) {
  const v = await db.techPackVersion.findFirst({ where: { id, techPack: { orgId } }, omit: { fileData: true }, include: { techPack: true } });
  if (!v) notFound();
  return v;
}
