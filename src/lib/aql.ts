/** Single sampling, normal inspection, general level II (ISO 2859-1 / ANSI Z1.4). Pure.
 *  Only lot sizes where all three AQLs share one sample size are built in; other lots are read from the buyer's chart and typed in. */
export const MAJOR_AQL = ["1.5", "2.5"] as const;
export const MINOR_AQL = "4.0";
export const AUTO_MIN = 151, AUTO_MAX = 35000;
// [largest lot, sample size, accept at 1.5, accept at 2.5, accept at 4.0]
const TABLE: [number, number, number, number, number][] = [[280, 32, 1, 2, 3], [500, 50, 2, 3, 5], [1200, 80, 3, 5, 7], [3200, 125, 5, 7, 10], [10000, 200, 7, 10, 14], [35000, 315, 10, 14, 21]];
export function plan(lot: number, major: (typeof MAJOR_AQL)[number]) {
  if (!Number.isInteger(lot) || lot < AUTO_MIN || lot > AUTO_MAX) return null;
  const r = TABLE.find((x) => lot <= x[0])!;
  return { sampleSize: r[1], majorAccept: major === "1.5" ? r[2] : r[3], minorAccept: r[4] };
}
export const judge = (x: { critical: number; major: number; minor: number; majorAccept: number; minorAccept: number }) => (x.critical === 0 && x.major <= x.majorAccept && x.minor <= x.minorAccept ? "PASS" : "FAIL");
export const STAGES = ["INLINE", "PRE_FINAL", "FINAL"] as const;
