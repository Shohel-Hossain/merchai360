import { iso } from "./dates";
import { firstDate, reachedOn, type Entry } from "./production";

/** Which TNA steps are proven finished by records already in the system. Matching is by activity name. */
export type Facts = {
  status: string; shippedDate: Date | null; quantity?: number; production?: Entry[]; inspections?: { stage: string; result: string; date: Date }[];
  samples: { type: string; status: string; submittedDate: Date | null; decisionDate: Date | null }[];
  bookings: { materialType: string; status: string; bookingDate: Date | null }[];
};
export type Step = { seq: number; name: string; dependsOn: number | null; status: string; notes?: string | null };
/** Marks a step a person reopened: automation leaves it to them from then on. */
export const REOPENED = "Reopened manually";
export type Done = { seq: number; date: Date; recorded: boolean; because: string };
/** Marks a tick whose real finishing date is unknown, so it is left out of on-time rates. */
export const UNDATED = "finishing date not recorded";

const SAMPLE: Record<string, string> = { development: "DEVELOPMENT", proto: "PROTO", fit: "FIT", "size set": "SIZE_SET", pp: "PP", top: "TOP", shipment: "SHIPMENT", photo: "PHOTO" };
const dated = (dates: (Date | null)[], now: Date) => { const d = dates.filter((x): x is Date => !!x && x <= now).sort((a, b) => +b - +a)[0]; return { date: d ?? now, recorded: !!d }; };

export function evidence(name: string, f: Facts, now: Date): Omit<Done, "seq"> | null {
  const n = name.trim().toLowerCase().replace(/\s+/g, " ");
  const booked = (types: string[], inHouse = false) => {
    const l = f.bookings.filter((b) => types.includes(b.materialType) && b.status !== "CANCELLED");
    if (!l.length || !l.every((b) => (inHouse ? b.status === "IN_HOUSE" : b.status !== "REQUISITION"))) return null;
    return { ...dated(inHouse ? [] : l.map((b) => b.bookingDate), now), because: inHouse ? "all fabric bookings are in-house" : "all matching materials are booked" };
  };
  const floor = (d: Date | null, because: string) => (d ? { ...dated([d], now), because } : null);
  if (n === "cutting start" && f.production?.length) return floor(firstDate(f.production, "cut"), "cutting is recorded in production");
  if (n === "sewing start" && f.production?.length) return floor(firstDate(f.production, "sewn"), "sewing is recorded in production");
  if (n === "production completion" && f.production?.length) return floor(reachedOn(f.production, "packed", f.quantity ?? 0), "the full order quantity is packed");
  if (n === "final inspection") { const ok = f.inspections?.filter((i) => i.stage === "FINAL" && i.result === "PASS").map((i) => i.date) ?? []; return ok.length ? { ...dated(ok, now), because: "the final inspection passed" } : null; }
  if (n === "order confirmation") return ["CONFIRMED", "IN_PRODUCTION", "SHIPPED", "CLOSED"].includes(f.status) ? { ...dated([], now), because: "the order is confirmed" } : null;
  if (n === "yarn booking") return booked(["YARN"]);
  if (n === "fabric booking") return booked(["FABRIC"]);
  if (n === "accessories booking" || n === "trims booking") return booked(["TRIM", "ACCESSORY", "PACKAGING"]);
  if (n === "fabric in-house") return booked(["FABRIC"], true);
  if (n === "ex-factory" || n === "shipment date") return ["SHIPPED", "CLOSED"].includes(f.status) && f.shippedDate ? { ...dated([f.shippedDate], now), because: `shipped on ${iso(f.shippedDate)}` } : null;
  const m = n.match(/^(development|proto|fit|size set|pp|top|shipment|photo)(?: sample)? (submission|approval)$/);
  if (!m) return null;
  const approval = m[2] === "approval";
  const s = f.samples.find((x) => x.type === SAMPLE[m[1]] && (approval ? x.status === "APPROVED" : ["SUBMITTED", "APPROVED"].includes(x.status)));
  return s ? { ...dated([approval ? s.decisionDate : s.submittedDate], now), because: `the ${m[1]} sample is ${approval ? "approved" : "submitted"}` } : null;
}

/** Steps that can be ticked now. A step is only ticked when the step it depends on is done too. Nothing is ever un-ticked, and reopened steps are left alone. */
export function completable(steps: Step[], f: Facts, now: Date): Done[] {
  const done = new Set(steps.filter((s) => s.status === "DONE").map((s) => s.seq)), out: Done[] = [];
  for (let again = true; again; ) {
    again = false;
    for (const s of steps) {
      if (done.has(s.seq) || s.notes?.includes(REOPENED) || (s.dependsOn != null && steps.some((x) => x.seq === s.dependsOn) && !done.has(s.dependsOn))) continue;
      const e = evidence(s.name, f, now);
      if (e) { done.add(s.seq); out.push({ seq: s.seq, ...e }); again = true; }
    }
  }
  return out;
}
