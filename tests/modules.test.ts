import { describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { blankCost, blankFabric, computeCost, sanitizeCost, type CostData } from "@/lib/costing";
import { calculate, CALCULATORS, type Entry } from "@/lib/calculators";
import { dependents, generate, parseTemplate, riskOf, STANDARD_TNA, templateText } from "@/lib/tna";
import { clean, compareSheets, findErrors, pivot } from "@/lib/sheets";
import { readSheets } from "@/lib/sheet-file";
import { parseBreakdown, orderValue } from "@/lib/order";
import { parseDate, iso } from "@/lib/dates";
import { tableExcel, tablePdf } from "@/lib/export/table";

const cost = (): CostData => ({ ...blankCost("USD"),
  fabrics: [{ ...blankFabric(), name: "Body", consumption: "3", unit: "kg", wastagePct: "10", price: "5", dyeing: "1", currency: "USD" }],
  cm: [{ name: "CM", amount: "12", basis: "DOZEN", currency: "USD" }], commercial: [{ name: "Commission", type: "PCT_FOB", value: "5", basis: "PIECE", currency: "USD" }],
  profitPct: "15", proposedFob: "4", buyerTarget: "3.5" });

describe("costing engine", () => {
  it("computes per piece from per-dozen inputs", () => {
    const r = computeCost(cost(), "USD");
    expect(r.sections.fabric.total).toBe("1.6500");   // 3 × 1.10 × (5 + 1) ÷ 12
    expect(r.manufacturing).toBe("2.6500");
    expect(r.targetFob).toBe("3.3125");               // 2.65 ÷ (1 − 0.20)
    expect(r.profit).toBe("1.1500");                  // 4 − 2.65 − 0.20
    expect(r.marginPct).toBe("28.75");
    expect(r.buyerDiff).toBe("0.5000");
    expect(r.missing).toEqual([]);
  });
  it("supports configurable wastage and profit rules", () => {
    const r = computeCost({ ...cost(), rules: { wastage: "GROSS_UP", profit: "ON_COST" } }, "USD");
    expect(r.sections.fabric.total).toBe("1.6667");
    expect(Number(r.targetFob)).toBeCloseTo((1.6667 + 1) * 1.15 / 0.95, 3);
  });
  it("never invents a missing price or exchange rate", () => {
    const a = cost(); a.fabrics[0].price = "";
    expect(computeCost(a, "USD").targetFob).toBeNull();
    const b = cost(); b.cm[0].currency = "BDT";
    expect(computeCost(b, "USD").missing).toContain("exchange rate for 1 BDT in USD");
    expect(computeCost({ ...b, rates: [{ currency: "BDT", rate: "0.01" }] }, "USD").sections.cm.total).toBe("0.0100");
  });
  it("blank costing has no total", () => expect(computeCost(blankCost("USD"), "USD").fixedCost).toBeNull());
  it("sanitizes untrusted payloads", () => expect(sanitizeCost({ fabrics: [{ name: 1, basis: "x", extra: "y" }] }, "USD").fabrics[0]).toMatchObject({ name: "1", basis: "PIECE" }));
});

const e = (o: Record<string, string>): Entry => Object.fromEntries(Object.entries(o).map(([k, v]) => { const [value, unit] = v.split(" "); return [k, { value, unit }]; }));
const first = (id: string, o: Record<string, string>) => calculate(id, e(o)).results[0].value;
const CASES: [string, Record<string, string>, string][] = [
  ["knit", { body: "70", sleeve: "22", la: "8", chest: "53", wa: "3", gsm: "180", w: "10" }, "2.6611 kg"],
  ["woven", { area: "15000", width: "150 cm", eff: "80", w: "0" }, "1.25 m"],
  ["sweater", { g: "453.59237", w: "0" }, "12 lb"],
  ["thread", { s1: "100", r1: "2.5", w: "10", qty: "1000", cone: "5000" }, "2.75 m"],
  ["rib", { l: "100", wd: "10", layers: "1", n: "1", gsm: "250", w: "0" }, "0.3 kg"],
  ["collar", { col: "25", nc: "1", cuf: "10", nf: "2", w: "0" }, "0.54 kg"],
  ["fabric-weight", { l: "100", wd: "2 m", gsm: "150" }, "30 kg"],
  ["garment-weight", { area: "10000", gsm: "180", t: "20" }, "200 g"],
  ["gsm", { g: "1.8", area: "100" }, "180"],
  ["width", { wd: "36 inch", layers: "2", gsm: "180" }, "72 inch"],
  ["yarn", { ne: "30" }, "30"],
  ["epi-ppi", { epi: "100", ppi: "100", warp: "40", weft: "40", c1: "0", c2: "0" }, "116.245"],
  ["cpi-wpi", { wales: "36", wd: "1 inch", courses: "48", l: "1 inch" }, "36"],
  ["stitch-length", { yarn: "280", wales: "100" }, "2.8 mm"],
  ["shrinkage", { b: "50", a: "47.5" }, "5 %"],
  ["marker", { area: "85000", l: "1 m", wd: "100 cm", pcs: "6" }, ""],
  ["wastage", { i: "100", u: "95" }, "5 %"],
  ["size-ratio", { sizes: "S,M,L", ratio: "1,1,1", qty: "100" }, "34 pcs"],
  ["requirement", { cons: "3", qty: "25000", w: "2" }, "6375"],
  ["carton", { qty: "1000", per: "24", l: "60", wd: "40", h: "30", gm: "200", c: "1" }, "42"],
  ["convert", { len: "1 yd" }, "914.4 mm"],
];
describe("consumption calculators", () => {
  it("has a case for every calculator", () => expect(CASES.map((c) => c[0]).sort()).toEqual(CALCULATORS.map((c) => c.id).sort()));
  for (const [id, input, want] of CASES) it(id, () => {
    if (!want) return expect(() => calculate(id, e(input))).toThrow(/larger than the marker/); // oversize pattern area is rejected
    expect(first(id, input)).toBe(want);
  });
  it("marker efficiency", () => expect(first("marker", { area: "8500", l: "1 m", wd: "100 cm", pcs: "6" })).toBe("85 %"));
  it("size ratio totals match", () => expect(calculate("size-ratio", e({ sizes: "S,M,L", ratio: "1,1,1", qty: "100" })).results.map((r) => parseInt(r.value)).reduce((a, b) => a + b)).toBe(100));
  it("requires inputs", () => { expect(() => calculate("gsm", e({ g: "1" }))).toThrow(/required/); expect(() => calculate("gsm", e({ g: "-1", area: "100" }))).toThrow(); expect(() => calculate("gsm", e({ g: "1", area: "0" }))).toThrow(/above zero/); });
});

describe("TNA", () => {
  const ship = parseDate("2027-03-01")!;
  it("counts back from shipment", () => { const a = generate(STANDARD_TNA, ship); expect(a).toHaveLength(16); expect(iso(a[15].planned)).toBe("2027-03-01"); expect(iso(a[0].planned)).toBe("2026-12-01"); });
  it("round-trips templates and rejects forward dependencies", () => { expect(parseTemplate(templateText(STANDARD_TNA))).toEqual(STANDARD_TNA); expect(() => parseTemplate("A | -1 | 2\nB | 0 |")).toThrow(/earlier/); });
  it("flags downstream risk", () => {
    const base = { actual: null, status: "PENDING" };
    const all = [{ ...base, seq: 1, planned: parseDate("2027-01-01")!, dependsOn: null }, { ...base, seq: 2, planned: parseDate("2027-02-01")!, dependsOn: 1 }];
    const now = parseDate("2027-01-10")!;
    expect(riskOf(all[0], all, now).risk).toBe("OVERDUE"); expect(riskOf(all[1], all, now).risk).toBe("AT_RISK"); expect(dependents(1, all)).toEqual([2]);
  });
});

describe("spreadsheets and orders", () => {
  const s = { name: "S", rows: [["Style", "Qty"], [" A ", "1,200"], ["B", 5], ["B", 5], [null, null], ["C", "007"]] };
  it("cleans without destroying codes", () => { const c = clean(s).sheet.rows; expect(c).toEqual([["Style", "Qty"], ["A", 1200], ["B", 5], ["C", "007"]]); });
  it("pivots and reports skipped text", () => { const p = pivot(clean(s).sheet, 0, 1, "sum"); expect(p.rows[0]).toEqual({ key: "A", value: 1200 }); expect(p.skipped).toBe(1); });
  it("finds errors and differences", () => { expect(findErrors({ name: "x", rows: [["#DIV/0!"]] })[0].cell).toBe("A1"); expect(compareSheets({ name: "a", rows: [["A", 1]] }, { name: "b", rows: [["A", 3]] }).changes[0].delta).toBe("2"); });
  it("reads csv and xlsx", async () => {
    expect((await readSheets("a.csv", new TextEncoder().encode('a,b\n"x, y",2\n')))[0].rows).toEqual([["a", "b"], ["x, y", "2"]]);
    const wb = new ExcelJS.Workbook(); const ws = wb.addWorksheet("T"); ws.addRow([2, { formula: "A1*2", result: 4 }]);
    const r = await readSheets("a.xlsx", new Uint8Array(await wb.xlsx.writeBuffer())); expect(r[0].rows[0]).toEqual([2, 4]); expect(r[0].formulas![0].formula).toBe("A1*2");
  });
  it("totals an order", () => { const b = parseBreakdown('[{"color":"Navy","sizes":[{"size":"S","qty":"100"},{"size":"M","qty":50}]}]'); expect(b.quantity).toBe(150); expect(orderValue(150, "5.85").toFixed(2)).toBe("877.50"); expect(() => parseBreakdown('[{"color":"N","sizes":[{"size":"S","qty":1.5}]}]')).toThrow(); });
  it("exports tables", async () => { const sec = [{ name: "A/B", columns: ["x"], rows: [["বাংলা"], ["y".repeat(500)]] }]; expect((await tableExcel("t", sec)).length).toBeGreaterThan(1000); expect((await tablePdf("t", sec)).length).toBeGreaterThan(1000); });
});
