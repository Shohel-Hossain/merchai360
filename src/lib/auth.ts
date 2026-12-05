import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "./db";
import { can, type AppRole, type Permission } from "./permissions";
import { GUEST_EMAIL, guestEnabled } from "./guest";

const COOKIE = "merch_session";
const TTL = 7 * 24 * 3600 * 1000;
const hash = (t: string) => createHash("sha256").update(t).digest("hex");

export async function createSession(userId: string) {
  const token = randomBytes(32).toString("base64url");
  await db.session.create({ data: { tokenHash: hash(token), userId, expiresAt: new Date(Date.now() + TTL) } });
  (await cookies()).set(COOKIE, token, {
    httpOnly: true, sameSite: "lax", path: "/", maxAge: TTL / 1000,
    secure: process.env.NODE_ENV === "production" && process.env.INSECURE_COOKIES !== "1",
  });
}

export async function destroySession() {
  const jar = await cookies();
  const t = jar.get(COOKIE)?.value;
  if (t) await db.session.deleteMany({ where: { tokenHash: hash(t) } });
  jar.delete(COOKIE);
}

/** Cached per request: the layout, the page and permission checks share one lookup. */
export const currentUser = cache(async () => {
  const t = (await cookies()).get(COOKIE)?.value;
  if (!t) return null;
  const s = await db.session.findUnique({ where: { tokenHash: hash(t) }, include: { user: { include: { org: true } } } });
  if (!s || s.expiresAt < new Date() || !s.user.active) return null;
  const guest = s.user.email === GUEST_EMAIL;
  if (guest && !guestEnabled()) return null;
  return { ...s.user, role: (guest ? "GUEST" : s.user.role) as AppRole };
});
export type CurrentUser = NonNullable<Awaited<ReturnType<typeof currentUser>>>;

export async function requireUser(permission: Permission = "view") {
  const u = await currentUser();
  if (!u) redirect("/login");
  if (!can(u.role, permission)) throw new Error("You do not have permission to do this.");
  return u;
}
