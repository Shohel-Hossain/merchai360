/** Calendar dates are stored as UTC midnight. "Today" follows Bangladesh time. */
export const today = () => new Date(new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Dhaka" }) + "T00:00:00Z");
export const iso = (d: Date | null | undefined) => (d ? d.toISOString().slice(0, 10) : "");
export const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86400000);
export const diffDays = (a: Date, b: Date) => Math.round((a.getTime() - b.getTime()) / 86400000);
export function parseDate(s: string, label = "Date") {
  if (!s) return null;
  const d = new Date(`${s}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || Number.isNaN(d.getTime()) || iso(d) !== s) throw new Error(`${label} is not a valid date.`);
  return d;
}
