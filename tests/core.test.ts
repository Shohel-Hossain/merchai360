import { describe, expect, it } from "vitest";
import ExcelJS from "exceljs";
import { calcBom, parseAmount, totalsByCurrency } from "@/lib/bom";
import { D, convertLength, parseMeasure } from "@/lib/units";
import { checkQuote, findRuleIssues } from "@/lib/analysis";
import { compareItems } from "@/lib/compare";
import { detectType } from "@/lib/files";
import { docxText, prepareDocument, xlsxText } from "@/lib/documents";
import { toItems } from "@/lib/extraction";
import { can } from "@/lib/permissions";
import { demoPack } from "../scripts/demo-content";

const line = (o: Partial<Record<"consumption" | "wastagePct" | "price", string>> = {}, unit = "kg", currency = "USD") => ({
  consumption: o.consumption ? new D(o.consumption) : null, wastagePct: o.wastagePct ? new D(o.wastagePct) : null, price: o.price ? new D(o.price) : null, unit, currency, status: "PENDING",
});

describe("BOM calculation", () => {
  it("computes requirement and value deterministically", () => {
    const r = calcBom(line({ consumption: "0.285", wastagePct: "5", price: "6.40" }), 25000);
    expect(r.requirement!.toString()).toBe("7481.25");   // 0.285 × 25000 × 1.05
    expect(r.value!.toFixed(2)).toBe("47880.00");        // 7481.25 × 6.40
  });
  it("has no binary floating point drift", () => expect(calcBom(line({ consumption: "0.1", wastagePct: "0", price: "0.2" }), 3).value!.toString()).toBe("0.06"));
  it("never assumes a missing input", () => {
    const r = calcBom(line({ consumption: "1", price: "2" }), 100);
    expect(r.requirement).toBeNull();
    expect(r.missing).toContain("wastage %");
    expect(calcBom(line({ consumption: "1", wastagePct: "0" }), null).missing).toEqual(["order quantity", "price"]);
  });
  it("keeps currencies separate", () => {
    const t = totalsByCurrency([line({ consumption: "1", wastagePct: "0", price: "2" }), line({ consumption: "1", wastagePct: "0", price: "100" }, "pc", "BDT"), line()], 10);
    expect(t.totals.map((x) => `${x.total} ${x.currency}`)).toEqual(["20 USD", "1000 BDT"]);
    expect(t.incomplete).toBe(1);
  });
  it("rejects invalid numbers", () => { expect(() => parseAmount("-1", "x")).toThrow(); expect(() => parseAmount("1,5", "x")).toThrow(); expect(parseAmount("", "x")).toBeNull(); });
});

describe("units", () => {
  it("parses fractions without guessing", () => { expect(parseMeasure("20 1/2")!.toString()).toBe("20.5"); expect(parseMeasure("3/4")!.toString()).toBe("0.75"); expect(parseMeasure("approx 20")).toBeNull(); });
  it("converts length", () => { expect(convertLength(new D(10), "in", "cm")!.toString()).toBe("25.4"); expect(convertLength(new D(1), "kg", "cm")).toBeNull(); });
});

describe("demo tech pack pipeline", () => {
  it("verifies every quote against the generated PDF and finds the planted problems", async () => {
    const demo = demoPack(1);
    const doc = await prepareDocument("application/pdf", new Uint8Array(await demo.pdf()));
    const items = toItems(demo.extraction, doc, "DEMO");
    expect(items.filter((i) => i.quoteCheck !== "VERIFIED")).toEqual([]);
    const issues = findRuleIssues(items as never).map((i) => i.message).join("\n");
    expect(issues).toMatch(/Fabric GSM \/ weight \(Body fabric\) has different values: 180 gsm vs 200 gsm/);
    expect(issues).toMatch(/Tolerance is not stated for: Sleeve length/);
    expect(issues).toMatch(/Testing requirement is not stated/);
  });
  it("highlights changed measurements between versions", async () => {
    const make = async (n: 1 | 2) => toItems(demoPack(n).extraction, await prepareDocument("application/pdf", new Uint8Array(await demoPack(n).pdf())), "DEMO") as never[];
    const changes = compareItems(await make(1), await make(2));
    const m = changes.find((c) => c.name === "Half chest width" && c.size === "M")!;
    expect(m.delta).toBe("+1.5 cm");
    expect(m.beyondTolerance).toBe(true);
    expect(changes.find((c) => c.name === "Half chest width" && c.size === "S")!.beyondTolerance).toBe(false);
    expect(changes.some((c) => c.name === "Body length from HPS")).toBe(false);
    expect(changes.some((c) => c.type === "ADDED" && c.after.includes("Sage")) || changes.some((c) => c.kind === "FIELD" && c.after.includes("Sage"))).toBe(true);
  });
});

describe("comparison across units", () => {
  const m = (value: string, unit: string) => ({ kind: "MEASUREMENT", key: "A", subject: "", label: "Chest", value, unit, size: "M", tolPlus: "", tolMinus: "", location: "", page: null });
  it("ignores an equivalent unit change", () => expect(compareItems([m("10", "in")], [m("25.4", "cm")])).toEqual([]));
  it("reports the real difference", () => expect(compareItems([m("10", "in")], [m("26", "cm")])[0].delta).toBe("+0.6 cm"));
});

describe("source checking", () => {
  it("flags quotes that are not in the file", () => {
    expect(checkQuote("180 GSM", 1, ["Weight: 180  GSM"], true)).toBe("VERIFIED");
    expect(checkQuote("180 GSM", 2, ["180 GSM", "none"], true)).toBe("OTHER_PAGE");
    expect(checkQuote("220 GSM", 1, ["180 GSM"], true)).toBe("NOT_FOUND");
    expect(checkQuote("180 GSM", 1, null, true)).toBe("UNCHECKABLE");
  });
});

describe("uploads", () => {
  it("rejects disguised and unsupported files", () => {
    expect(() => detectType("a.pdf", new TextEncoder().encode("<html>"))).toThrow(/does not match/);
    expect(() => detectType("a.exe", new Uint8Array([1]))).toThrow(/Unsupported/);
    expect(() => detectType("a.xls", new Uint8Array([1]))).toThrow(/Old/);
  });
  it("reads Excel with cell references", async () => {
    const wb = new ExcelJS.Workbook(); const ws = wb.addWorksheet("Spec"); ws.addRow(["Fabric GSM", 180]);
    expect(await xlsxText(new Uint8Array(await wb.xlsx.writeBuffer()))).toContain("[A1] Fabric GSM | [B1] 180");
  });
  it("reads Word tables", async () => {
    const { readFile } = await import("node:fs/promises");
    const t = await docxText(await readFile("tests/fixtures/spec.docx"));
    expect(t).toContain("Fabric GSM");
    expect(t).toMatch(/Chest \| .*52/);
  });
});

describe("roles", () => {
  it("limits approval to managers and admins", () => { expect(can("MERCHANDISER", "approve")).toBe(false); expect(can("MANAGER", "approve")).toBe(true); expect(can("VIEWER", "upload")).toBe(false); });
});
