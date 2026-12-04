import { addDays, diffDays } from "./dates";
export type TemplateRow = { name: string; offset: number; dependsOn: number | null };
/** offset = days relative to the shipment date. A starting point only: edit it to match each buyer and factory. */
export const STANDARD_TNA: TemplateRow[] = ([
  ["Order confirmation", -90, null], ["Yarn booking", -85, 1], ["Fabric booking", -80, 2], ["Lab dip submission", -75, 1], ["Lab dip approval", -65, 4], ["Strike-off approval", -60, 1],
  ["Accessories booking", -60, 1], ["Fabric in-house", -35, 3], ["PP meeting", -30, 5], ["Cutting start", -28, 8], ["Sewing start", -24, 10], ["Production completion", -8, 11],
  ["Shipment booking", -10, 1], ["Final inspection", -6, 12], ["Ex-factory", -4, 14], ["Shipment date", 0, 15],
] as const).map(([name, offset, dependsOn]) => ({ name, offset, dependsOn }));

export const templateText = (rows: TemplateRow[]) => rows.map((r) => `${r.name} | ${r.offset} | ${r.dependsOn ?? ""}`).join("\n");
export function parseTemplate(text: string): TemplateRow[] {
  const rows = text.split("\n").map((l) => l.trim()).filter(Boolean).map((l, i) => {
    const [name, off, dep] = l.split("|").map((x) => x.trim());
    if (!name || !/^-?\d{1,4}$/.test(off ?? "")) throw new Error(`Line ${i + 1}: use "Activity | days from shipment | depends on line number".`);
    const dependsOn = dep ? Number(dep) : null;
    if (dependsOn != null && (!Number.isInteger(dependsOn) || dependsOn < 1 || dependsOn > i)) throw new Error(`Line ${i + 1}: it can only depend on an earlier line.`);
    return { name: name.slice(0, 120), offset: Number(off), dependsOn };
  });
  if (!rows.length || rows.length > 100) throw new Error("A template needs 1 to 100 activities.");
  return rows;
}
export const generate = (rows: TemplateRow[], shipment: Date) => rows.map((r, i) => ({ seq: i + 1, name: r.name, planned: addDays(shipment, r.offset), dependsOn: r.dependsOn }));

export type Act = { seq: number; planned: Date; actual: Date | null; dependsOn: number | null; status: string };
export type Risk = "DONE" | "LATE_DONE" | "OVERDUE" | "AT_RISK" | "DUE_SOON" | "ON_TRACK";
/** Rule-based delay alert. A task is at risk when something upstream is already late. */
export function riskOf(a: Act, all: Act[], now: Date): { risk: Risk; why: string } {
  if (a.status === "DONE") return a.actual && a.actual > a.planned ? { risk: "LATE_DONE", why: `Completed ${diffDays(a.actual, a.planned)} days late` } : { risk: "DONE", why: "" };
  const left = diffDays(a.planned, now);
  if (left < 0) return { risk: "OVERDUE", why: `${-left} days overdue` };
  let p = a.dependsOn; const seen = new Set<number>();
  while (p && !seen.has(p)) { seen.add(p); const up = all.find((x) => x.seq === p); if (!up) break; if (up.status !== "DONE" && up.planned < now) return { risk: "AT_RISK", why: `Waiting on step ${up.seq}, which is overdue` }; p = up.dependsOn; }
  const direct = all.find((x) => x.seq === a.dependsOn);
  if (left <= 3 && direct && direct.status !== "DONE") return { risk: "AT_RISK", why: `Due in ${left} days but step ${direct.seq} is not done` };
  return left <= 7 ? { risk: "DUE_SOON", why: `Due in ${left} days` } : { risk: "ON_TRACK", why: "" };
}
/** All activities downstream of seq. */
export function dependents(seq: number, all: { seq: number; dependsOn: number | null }[]): number[] {
  const out = new Set<number>();
  const walk = (s: number) => all.filter((x) => x.dependsOn === s && !out.has(x.seq)).forEach((x) => { out.add(x.seq); walk(x.seq); });
  walk(seq);
  return [...out];
}
