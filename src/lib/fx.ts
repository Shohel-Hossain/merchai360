import Decimal from "decimal.js";
/** rates[X] means: 1 X = rates[X] units of the base currency. */
export type OrgSettings = { base?: string; rates?: Record<string, string>; ratesUpdated?: string; costPreset?: unknown };
export function convert(amount: Decimal | string, from: string, s: OrgSettings): Decimal | null {
  const base = s.base || "USD";
  if (from === base) return new Decimal(amount.toString());
  const r = s.rates?.[from];
  return r ? new Decimal(amount.toString()).mul(r) : null;
}
