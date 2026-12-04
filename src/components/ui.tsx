const tones: Record<string, string> = {
  green: "bg-emerald-50 text-emerald-700 border-emerald-200", amber: "bg-amber-50 text-amber-800 border-amber-200",
  red: "bg-red-50 text-red-700 border-red-200", gray: "bg-slate-100 text-slate-600 border-slate-200", blue: "bg-indigo-50 text-indigo-700 border-indigo-200",
};
const toneOf: Record<string, string> = {
  APPROVED: "green", CONFIRMED: "green", VERIFIED: "green", REVIEW: "blue", EXTRACTING: "blue", UPLOADED: "gray",
  PENDING: "amber", OTHER_PAGE: "amber", UNCHECKABLE: "gray", NOT_FOUND: "red", FAILED: "red", REJECTED: "red",
  NEW: "blue", CONFIRMED_ORDER: "green", IN_PRODUCTION: "blue", SHIPPED: "green", SUBMITTED: "blue", DRAFT: "gray", DONE: "green", OVERDUE: "red", AT_RISK: "amber", DUE_SOON: "amber", ON_TRACK: "gray", LATE_DONE: "amber", REQUISITION: "amber", BOOKED: "blue", PARTIAL: "amber", IN_HOUSE: "green", REQUESTED: "amber", HIGH: "red", MEDIUM: "amber", LOW: "gray",
};
export const Badge = ({ value, children, tone }: { value?: string; children?: React.ReactNode; tone?: string }) => (
  <span className={`inline-block whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-medium ${tones[tone ?? toneOf[value ?? ""] ?? "gray"]}`}>{children ?? value?.replace("_", " ")}</span>
);
export function Flash({ error, notice }: { error?: string; notice?: string }) {
  return <>
    {error && <p role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
    {notice && <p role="status" className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{notice}</p>}
  </>;
}
export const Table = ({ head, children, empty }: { head: string[]; children: React.ReactNode[]; empty: string }) => (
  <div className="card overflow-x-auto">
    <table className="table"><thead><tr>{head.map((h) => <th key={h}>{h}</th>)}</tr></thead><tbody>{children}</tbody></table>
    {!children.length && <p className="p-6 text-center text-sm text-slate-500">{empty}</p>}
  </div>
);
