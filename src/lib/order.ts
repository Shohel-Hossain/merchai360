import Decimal from "decimal.js";
export type Breakdown = { color: string; sizes: { size: string; qty: number }[] }[];
export function parseBreakdown(json: string): { breakdown: Breakdown; quantity: number } {
  let raw: unknown;
  try { raw = JSON.parse(json || "[]"); } catch { throw new Error("The size breakdown could not be read."); }
  if (!Array.isArray(raw) || raw.length > 100) throw new Error("The size breakdown is invalid.");
  let quantity = 0;
  const breakdown = raw.map((c) => {
    const color = String(c?.color ?? "").trim().slice(0, 80);
    if (!color) throw new Error("Every breakdown row needs a color.");
    const sizes = (Array.isArray(c.sizes) ? c.sizes : []).slice(0, 40).map((s: { size?: unknown; qty?: unknown }) => {
      const size = String(s.size ?? "").trim().slice(0, 20), qty = Number(s.qty || 0);
      if (!size || !Number.isInteger(qty) || qty < 0 || qty > 10_000_000) throw new Error("Quantities must be whole numbers, and each size needs a name.");
      quantity += qty;
      return { size, qty };
    });
    return { color, sizes };
  });
  return { breakdown, quantity };
}
export const orderValue = (qty: number, unitPrice: { toString(): string }) => new Decimal(qty).mul(unitPrice.toString()).toDecimalPlaces(2);
