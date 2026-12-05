/** Daily floor figures and what they mean for the shipment. Pure. */
import { addDays, iso } from "./dates";

export type Entry = { orderId: string; date: Date; cut: number; sewn: number; finished: number; packed: number; rejected: number };
export const STAGES = ["cut", "sewn", "finished", "packed"] as const;
export type Stage = (typeof STAGES)[number];

const sorted = (e: Entry[]) => [...e].sort((a, b) => +a.date - +b.date);
export const firstDate = (e: Entry[], k: Stage) => sorted(e).find((x) => x[k] > 0)?.date ?? null;
/** The day the running total first reached the order quantity. */
export function reachedOn(e: Entry[], k: Stage, quantity: number) {
  let sum = 0;
  for (const x of sorted(e)) { sum += x[k]; if (quantity > 0 && sum >= quantity) return x.date; }
  return null;
}

export function progress(e: Entry[], quantity: number, now: Date) {
  const total = { cut: 0, sewn: 0, finished: 0, packed: 0, rejected: 0 };
  for (const x of e) for (const k of [...STAGES, "rejected"] as const) total[k] += x[k];
  const byDay = new Map<string, number>();
  for (const x of sorted(e)) if (x.sewn > 0) byDay.set(iso(x.date), (byDay.get(iso(x.date)) ?? 0) + x.sewn);
  const recent = [...byDay.values()].slice(-7), perDay = recent.length >= 2 ? Math.round(recent.reduce((a, b) => a + b, 0) / recent.length) : null;
  const remaining = Math.max(0, quantity - total.sewn);
  let finish: Date | null = null;
  if (perDay && remaining) {
    // Fridays are counted as the weekly holiday.
    let left = Math.ceil(remaining / perDay), d = now;
    for (let i = 0; left > 0 && i < 1500; i++) { d = addDays(d, 1); if (d.getUTCDay() !== 5) left--; }
    finish = d;
  }
  const last = sorted(e).at(-1)?.date ?? null;
  return { total, perDay, remaining, finish, last, pct: (k: Stage) => (quantity ? Math.round((total[k] / quantity) * 100) : 0) };
}
