import { db } from "./db";
import { rateLimit } from "./ratelimit";

/** Visitors without a password share these ceilings, so one of them cannot fill the database or drain the AI quota without end. */
export const GUEST_LIMITS = { uploadsPerDay: 30, storageBytes: 100 * 1048576, workbooks: 50, analysesPerDay: 15, aiPerHour: 30, aiPerDay: 100 };
type User = { orgId: string; role: string };
const DAY = 86400;

export async function guestUpload(user: User, size: number, workbook = false) {
  if (user.role !== "GUEST") return;
  const [packs, docs, books] = await Promise.all([
    db.techPackVersion.aggregate({ where: { techPack: { orgId: user.orgId } }, _sum: { fileSize: true } }),
    db.document.aggregate({ where: { orgId: user.orgId }, _sum: { fileSize: true } }),
    db.workbook.count({ where: { orgId: user.orgId } }),
  ]);
  if ((packs._sum.fileSize ?? 0) + (docs._sum.fileSize ?? 0) + size > GUEST_LIMITS.storageBytes || (workbook && books >= GUEST_LIMITS.workbooks))
    throw new Error("The guest space is full. Sign in with an account to upload.");
  if (!(await rateLimit(`guest-upload:${user.orgId}`, GUEST_LIMITS.uploadsPerDay, DAY))) throw new Error("Today's guest upload limit is used up. Try tomorrow, or sign in with an account.");
}

export async function guestAnalysis(user: User) {
  if (user.role === "GUEST" && !(await rateLimit(`guest-extract:${user.orgId}`, GUEST_LIMITS.analysesPerDay, DAY))) throw new Error("Today's guest analysis limit is used up. Try tomorrow, or sign in with an account.");
}

export async function guestAi(user: User) {
  if (user.role !== "GUEST") return;
  if (!(await rateLimit(`guest-ai-hour:${user.orgId}`, GUEST_LIMITS.aiPerHour, 3600)) || !(await rateLimit(`guest-ai-day:${user.orgId}`, GUEST_LIMITS.aiPerDay, DAY))) throw new Error("The guest AI limit is used up for now. Try later, or sign in with an account.");
}
