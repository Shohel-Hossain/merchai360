/** One source for the fictional sample tech packs and the prepared (non-AI) demo extraction, so quotes match the PDF. */
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import type { Extraction } from "../src/lib/ai/schema";
import type { FieldKey } from "../src/lib/catalog";

type F = [FieldKey, string, string, string, string]; // key, subject, value, unit, printed line
type B = [Extraction["bom"][number]["category"], string, string, string, string]; // category, item, description, placement, printed line
const SIZES = ["S", "M", "L", "XL"];

export function demoPack(version: 1 | 2) {
  const gsm = "180";
  const fields: F[][] = [[
    ["buyer_name", "", "Nordvik Apparel (fictional)", "", "Buyer: Nordvik Apparel (fictional)"],
    ["style_number", "", "NV-KT-2417", "", "Style No: NV-KT-2417"],
    ["product_description", "", "Men's short sleeve pique polo", "", "Description: Men's short sleeve pique polo"],
    ["season", "", "Spring/Summer 2027", "", "Season: Spring/Summer 2027"],
    ["gender", "", "Men", "", "Gender: Men"],
    ["fabric_composition", "Body fabric", "100% combed cotton", "", "Body fabric composition: 100% combed cotton"],
    ["fabric_construction", "Body fabric", "Single pique", "", "Body fabric construction: Single pique"],
    ["fabric_gsm", "Body fabric", gsm, "GSM", `Body fabric weight: ${gsm} GSM`],
    ["color", "", "Navy 19-4024 TCX", "", "Color 1: Navy 19-4024 TCX"],
    ["color", "", version === 1 ? "White 11-0601 TCX" : "Sage 16-0110 TCX", "", version === 1 ? "Color 2: White 11-0601 TCX" : "Color 2: Sage 16-0110 TCX"],
    ["size_range", "", "S, M, L, XL", "", "Size range: S, M, L, XL"],
  ], [
    ["stitch_detail", "Hem", "Twin needle coverstitch", "", "Hem: Twin needle coverstitch"],
    ["embroidery", "Left chest", "Logo embroidery, tonal thread", "", "Embroidery: Logo embroidery, tonal thread, left chest"],
    ["label_spec", "Main label", "Woven main label at center back neck", "", "Woven main label at center back neck"],
    ["washing", "", "Machine wash 30 C, do not bleach", "", "Care: Machine wash 30 C, do not bleach"],
    ["packing", "", "Single piece fold, 24 pieces per export carton", "", "Packing: Single piece fold, 24 pieces per export carton"],
  ]];
  if (version === 1) fields[1].push(["fabric_gsm", "Body fabric", "200", "GSM", "Fabric note: body pique 200 GSM"]);

  const chest = version === 1 ? ["50", "53", "56", "59"] : ["51", "54.5", "57.5", "60.5"];
  const length = ["70", "72", "74", "76"];
  const sleeve = version === 1 ? ["21", "22", "23", "24"] : ["21.5", "22.5", "23.5", "24.5"];
  const poms = [
    { code: "A", name: "Half chest width", values: chest, tol: "1" },
    { code: "B", name: "Body length from HPS", values: length, tol: "1" },
    { code: "C", name: "Sleeve length", values: sleeve, tol: version === 1 ? "" : "0.5" },
  ];
  const pomLine = (p: (typeof poms)[number]) => `${p.code}  ${p.name} (cm):  ${SIZES.map((s, i) => `${s} ${p.values[i]}`).join("   ")}   Tolerance: ${p.tol ? `+/- ${p.tol}` : "-"}`;

  const bom: B[] = [
    ["FABRIC", "Body fabric", "100% combed cotton single pique", "Body and sleeves", "Fabric: 100% combed cotton single pique - body and sleeves"],
    ["FABRIC", "Collar and cuff", "Flat knit rib, matched to body", "Collar and cuffs", "Collar/cuff: Flat knit rib, matched to body"],
    ["TRIM", "Button", "4-hole resin button 18L, 3 per garment", "Placket", "Button: 4-hole resin button 18L, 3 per garment"],
    ["TRIM", "Sewing thread", "Spun polyester 40/2, matched to body", "All seams", "Thread: Spun polyester 40/2, matched to body"],
    ["ACCESSORY", "Main label", "Woven damask main label", "Center back neck", "Main label: Woven damask main label"],
    ["ACCESSORY", "Hangtag", "Recycled board hangtag", "Left side", "Hangtag: Recycled board hangtag"],
    ["PACKAGING", "Polybag", "Recycled LDPE polybag with size sticker", "Packing", "Polybag: Recycled LDPE polybag with size sticker"],
    ["PACKAGING", "Carton", "5-ply export carton, 24 pieces", "Packing", "Carton: 5-ply export carton, 24 pieces"],
  ];

  const pages = [
    ["GENERAL AND FABRIC", ...fields[0].map((f) => f[4])],
    ["MEASUREMENT CHART", ...poms.map(pomLine)],
    ["CONSTRUCTION, TRIMS AND PACKING", ...fields[1].map((f) => f[4]), ...bom.map((b) => b[4])],
  ];
  const src = (page: number, location: string, quote: string) => ({ page, location, quote, uncertain: false });
  const extraction: Extraction = {
    summary: `Fictional demo style NV-KT-2417: men's short sleeve pique polo for Spring/Summer 2027 in 100% combed cotton single pique, sizes S to XL, with tonal left-chest logo embroidery. ${version === 1 ? "Two different body fabric weights are stated and sleeve length has no tolerance." : "Revision 2 changes chest and sleeve measurements and replaces White with Sage."}`,
    fields: fields.flatMap((page, p) => page.map((f) => ({ key: f[0], subject: f[1], label: "", value: f[2], unit: f[3], ...src(p ? 3 : 1, p ? "Construction section" : "General section", f[4]) }))),
    measurements: poms.flatMap((m) => SIZES.map((size, i) => ({ code: m.code, name: m.name, size, value: m.values[i], unit: "cm", tolPlus: m.tol, tolMinus: m.tol, ...src(2, "Measurement chart", pomLine(m)) }))),
    bom: bom.map((b) => ({ category: b[0], item: b[1], description: b[2], placement: b[3], color: "", supplier: "", consumption: "", unit: "", price: "", currency: "", ...src(3, "Trims list", b[4]) })),
    issues: [
      { type: "MISSING", severity: "HIGH", message: "Fabric and trim consumption, prices and wastage are not stated in the tech pack.", location: "p.3" },
      { type: "MISSING", severity: "MEDIUM", message: "Care label wording and content are not specified.", location: "p.3" },
    ],
    questions: [{ question: "Could you share the care label artwork, wording and fibre content text?", reason: "Needed before label booking." }],
  };

  async function pdf() {
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica), bold = await doc.embedFont(StandardFonts.HelveticaBold);
    pages.forEach((lines, i) => {
      const p = doc.addPage([842, 595]);
      p.drawText(`SAMPLE TECH PACK (FICTIONAL)  NV-KT-2417  Revision ${version}  Page ${i + 1}`, { x: 40, y: 555, size: 10, font, color: rgb(0.4, 0.4, 0.4) });
      lines.forEach((l, n) => p.drawText(l, { x: 40, y: 525 - n * 22, size: n ? 10 : 15, font: n ? font : bold }));
    });
    doc.setCreationDate(new Date("2026-12-01T00:00:00Z")); doc.setModificationDate(new Date("2026-12-01T00:00:00Z"));
    return doc.save();
  }
  return { extraction, pdf };
}
