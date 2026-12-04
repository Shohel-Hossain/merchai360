import { Prisma } from "../generated/prisma/client";
export const D = Prisma.Decimal;
export type Dec = Prisma.Decimal;

const LENGTH_MM: Record<string, string> = { mm: "1", cm: "10", m: "1000", in: "25.4", inch: "25.4", inches: "25.4", '"': "25.4", yd: "914.4", yard: "914.4" };

export const lengthUnit = (u: string) => LENGTH_MM[u.trim().toLowerCase()] ? u.trim().toLowerCase() : null;

export function convertLength(v: Dec, from: string, to: string): Dec | null {
  const f = LENGTH_MM[from.trim().toLowerCase()], t = LENGTH_MM[to.trim().toLowerCase()];
  if (!f || !t) return null;
  return v.mul(f).div(t);
}

/** Parses "52", "52.5", "1/2", "20 1/2" or "20-1/2". Returns null for anything else, never a guess. */
export function parseMeasure(s: string): Dec | null {
  const t = s.trim().replace(",", ".").replace(/^[±+]/, "");
  if (/^-?\d+(\.\d+)?$/.test(t)) return new D(t);
  const m = t.match(/^(?:(\d+)[\s-]+)?(\d+)\/(\d+)$/);
  if (m && Number(m[3]) !== 0) return new D(m[1] ?? 0).add(new D(m[2]).div(m[3]));
  return null;
}
