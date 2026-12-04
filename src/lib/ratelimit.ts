import { db } from "./db";
/** Database-backed sliding window, so limits hold across server instances. */
export async function rateLimit(key: string, max: number, windowSec: number) {
  const since = new Date(Date.now() - windowSec * 1000);
  await db.rateEvent.deleteMany({ where: { key, createdAt: { lt: since } } });
  if ((await db.rateEvent.count({ where: { key } })) >= max) return false;
  await db.rateEvent.create({ data: { key } });
  return true;
}
