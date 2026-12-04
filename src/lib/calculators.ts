/** Consumption calculator library. Pure and client-safe. Every input is entered by the user; nothing is pre-assumed. */
export type Dim = "length" | "weight" | "number" | "percent" | "list";
export type Input = { key: string; label: string; dim: Dim; unit?: string; optional?: boolean; hint?: string };
export type Out = { steps: string[]; results: { label: string; value: string }[] };
export type Calculator = { id: string; name: string; formula: string; inputs: Input[]; run: (v: Record<string, number>, text: Record<string, string>) => Out };

export const UNITS: Record<"length" | "weight", Record<string, number>> = {
  length: { mm: 0.1, cm: 1, m: 100, inch: 2.54, yd: 91.44 }, // to cm
  weight: { g: 1, kg: 1000, lb: 453.59237, oz: 28.349523125 }, // to g
};
export const fmt = (n: number) => { if (!Number.isFinite(n)) throw new Error("The inputs do not give a finite result. Check for zero values."); return String(Number(n.toFixed(4))); };
const L = (key: string, label: string, unit = "cm", o: Partial<Input> = {}): Input => ({ key, label, dim: "length", unit, ...o });
const W = (key: string, label: string, unit = "g", o: Partial<Input> = {}): Input => ({ key, label, dim: "weight", unit, ...o });
const N = (key: string, label: string, o: Partial<Input> = {}): Input => ({ key, label, dim: "number", ...o });
const P = (key: string, label: string, o: Partial<Input> = {}): Input => ({ key, label, dim: "percent", ...o });
const R = (label: string, value: number, unit = "") => ({ label, value: `${fmt(value)}${unit ? " " + unit : ""}` });
const wst = (base: number, w: number) => base * (1 + w / 100);
const below100 = (x: number, what: string) => { if (x >= 100) throw new Error(`${what} must be below 100%.`); return x; };
const positive = (x: number, what: string) => { if (x <= 0) throw new Error(`${what} must be above zero.`); return x; };

export const CALCULATORS: Calculator[] = [
  { id: "knit", name: "Knit fabric consumption", formula: "kg/dozen = (body length + sleeve length + length allowance) × (½ chest + width allowance) × 2 × GSM × 12 ÷ 10,000,000 × (1 + wastage)",
    inputs: [L("body", "Body length"), L("sleeve", "Sleeve length (0 for sleeveless)"), L("la", "Total length allowance"), L("chest", "½ chest width"), L("wa", "Width allowance"), N("gsm", "GSM"), P("w", "Wastage")],
    run: (v) => { const len = v.body + v.sleeve + v.la, wid = (v.chest + v.wa) * 2, area = len * wid, net = area * v.gsm * 12 / 1e7, g = wst(net, v.w);
      return { steps: [`Length = ${fmt(v.body)} + ${fmt(v.sleeve)} + ${fmt(v.la)} = ${fmt(len)} cm`, `Full width = (${fmt(v.chest)} + ${fmt(v.wa)}) × 2 = ${fmt(wid)} cm`, `Area = ${fmt(area)} cm²`, `Net = area × ${v.gsm} × 12 ÷ 10^7 = ${fmt(net)} kg/dz`, `With ${v.w}% wastage = ${fmt(g)} kg/dz`], results: [R("Consumption per dozen", g, "kg"), R("Consumption per piece", g / 12, "kg")] }; } },
  { id: "woven", name: "Woven fabric consumption (area method)", formula: "length per piece = total pattern area ÷ (usable width × marker efficiency) × (1 + wastage)",
    inputs: [N("area", "Total pattern area per piece (cm²)"), L("width", "Usable fabric width", "inch"), P("eff", "Marker efficiency"), P("w", "Wastage")],
    run: (v) => { positive(v.width, "Width"); positive(v.eff, "Efficiency"); const net = v.area / (v.width * v.eff / 100) / 100, g = wst(net, v.w);
      return { steps: [`Net length = ${v.area} ÷ (${fmt(v.width)} cm × ${v.eff}%) = ${fmt(net)} m`, `With wastage = ${fmt(g)} m`], results: [R("Per piece", g, "m"), R("Per piece", g / 0.9144, "yd"), R("Per dozen", g * 12 / 0.9144, "yd")] }; } },
  { id: "sweater", name: "Sweater yarn consumption", formula: "lb/dozen = knitted garment weight × 12 × (1 + process loss) ÷ 453.59237",
    inputs: [W("g", "Weight of one knitted garment"), P("w", "Process loss / wastage")],
    run: (v) => { const dz = wst(v.g * 12, v.w); return { steps: [`${fmt(v.g)} g × 12 × (1 + ${v.w}%) = ${fmt(dz)} g/dz`], results: [R("Yarn per dozen", dz / 453.59237, "lb"), R("Yarn per dozen", dz / 1000, "kg")] }; } },
  { id: "thread", name: "Sewing thread consumption", formula: "thread = Σ(seam length × thread ratio) × (1 + wastage). Take ratios from your thread supplier or a seam test.",
    inputs: [L("s1", "Seam length 1"), N("r1", "Thread ratio 1"), L("s2", "Seam length 2", "cm", { optional: true }), N("r2", "Thread ratio 2", { optional: true }), L("s3", "Seam length 3", "cm", { optional: true }), N("r3", "Thread ratio 3", { optional: true }), P("w", "Wastage"), N("qty", "Order quantity (pieces)"), L("cone", "Length per cone", "m")],
    run: (v) => { let t = 0; const steps: string[] = []; for (const i of [1, 2, 3]) { const s = v[`s${i}`], r = v[`r${i}`]; if ((s == null) !== (r == null)) throw new Error(`Enter both seam length ${i} and ratio ${i}.`); if (s != null) { t += s * r; steps.push(`Seam ${i}: ${fmt(s)} cm × ${r} = ${fmt(s * r)} cm`); } }
      const pc = wst(t, v.w) / 100, total = pc * v.qty; positive(v.cone, "Cone length"); const cones = Math.ceil(total / (v.cone / 100)); steps.push(`Per piece with wastage = ${fmt(pc)} m`, `Order total = ${fmt(total)} m; cones = round up(${fmt(total)} ÷ ${fmt(v.cone / 100)})`);
      return { steps, results: [R("Per piece", pc, "m"), R("Order total", total, "m"), R("Cones", cones)] }; } },
  { id: "rib", name: "Rib consumption", formula: "kg/dozen = cut length × cut width × layers × pieces per garment × GSM × 12 ÷ 10,000,000 × (1 + wastage)",
    inputs: [L("l", "Rib cut length"), L("wd", "Rib cut width"), N("layers", "Layers"), N("n", "Rib pieces per garment"), N("gsm", "Rib GSM"), P("w", "Wastage")],
    run: (v) => { const net = v.l * v.wd * v.layers * v.n * v.gsm * 12 / 1e7, g = wst(net, v.w); return { steps: [`Net = ${fmt(v.l)} × ${fmt(v.wd)} × ${v.layers} × ${v.n} × ${v.gsm} × 12 ÷ 10^7 = ${fmt(net)} kg`, `With wastage = ${fmt(g)} kg`], results: [R("Per dozen", g, "kg"), R("Per piece", g / 12 * 1000, "g")] }; } },
  { id: "collar", name: "Collar and cuff consumption", formula: "kg/dozen = (collar weight × collars + cuff weight × cuffs) × 12 × (1 + wastage) ÷ 1000",
    inputs: [W("col", "Weight of one collar"), N("nc", "Collars per garment"), W("cuf", "Weight of one cuff"), N("nf", "Cuffs per garment"), P("w", "Wastage")],
    run: (v) => { const g = v.col * v.nc + v.cuf * v.nf, dz = wst(g * 12, v.w) / 1000; return { steps: [`Per garment = ${fmt(g)} g`, `Per dozen with wastage = ${fmt(dz)} kg`], results: [R("Per dozen", dz, "kg"), R("Collar sets for 100 pcs incl. wastage", Math.ceil(wst(100, v.w)))] }; } },
  { id: "fabric-weight", name: "Fabric weight", formula: "kg = length (m) × width (m) × GSM ÷ 1000", inputs: [L("l", "Fabric length", "m"), L("wd", "Fabric width (open)", "inch"), N("gsm", "GSM")],
    run: (v) => { const kg = v.l / 100 * v.wd / 100 * v.gsm / 1000; return { steps: [`${fmt(v.l / 100)} m × ${fmt(v.wd / 100)} m × ${v.gsm} ÷ 1000 = ${fmt(kg)} kg`], results: [R("Weight", kg, "kg"), R("Weight", kg * 2.2046226218, "lb")] }; } },
  { id: "garment-weight", name: "Garment weight", formula: "g = fabric area in garment (cm²) × GSM ÷ 10,000 + trims weight", inputs: [N("area", "Fabric area in finished garment (cm²)"), N("gsm", "GSM"), W("t", "Trims weight")],
    run: (v) => { const f = v.area * v.gsm / 1e4; return { steps: [`Fabric = ${v.area} × ${v.gsm} ÷ 10,000 = ${fmt(f)} g`, `Total = ${fmt(f)} + ${fmt(v.t)}`], results: [R("Garment weight", f + v.t, "g")] }; } },
  { id: "gsm", name: "GSM from a cut sample", formula: "GSM = sample weight (g) ÷ sample area (m²)", inputs: [W("g", "Sample weight"), N("area", "Sample area (cm²), e.g. 100 for a GSM cutter")],
    run: (v) => { positive(v.area, "Area"); const gsm = v.g / (v.area / 1e4); return { steps: [`${fmt(v.g)} g ÷ ${fmt(v.area / 1e4)} m²`], results: [R("GSM", gsm), R("Ounces per square yard", gsm / 33.9057, "oz/yd²")] }; } },
  { id: "width", name: "Fabric width and linear weight", formula: "g per linear metre = GSM × open width (m). Tubular fabric: open width = 2 × tube width.", inputs: [L("wd", "Fabric width as measured", "inch"), N("layers", "Layers (1 open, 2 tubular)"), N("gsm", "GSM")],
    run: (v) => { const open = v.wd * v.layers, glm = v.gsm * open / 100; positive(glm, "Width and GSM"); return { steps: [`Open width = ${fmt(open)} cm`, `GLM = ${v.gsm} × ${fmt(open / 100)} = ${fmt(glm)} g/m`], results: [R("Open width", open / 2.54, "inch"), R("Open width", open, "cm"), R("Linear weight", glm, "g/m"), R("Metres per kg", 1000 / glm, "m"), R("Yards per kg", 1000 / glm / 0.9144, "yd")] }; } },
  { id: "yarn", name: "Yarn count conversion", formula: "Tex = 590.54 ÷ Ne; Nm = 1.6934 × Ne; Denier = 9 × Tex. Enter exactly one count.", inputs: [N("ne", "English cotton count (Ne)", { optional: true }), N("nm", "Metric count (Nm)", { optional: true }), N("tex", "Tex", { optional: true }), N("den", "Denier", { optional: true })],
    run: (v) => { const given = ["ne", "nm", "tex", "den"].filter((k) => v[k] != null); if (given.length !== 1) throw new Error("Enter exactly one yarn count."); const k = given[0]; positive(v[k], "Count");
      const tex = k === "ne" ? 590.5412 / v.ne : k === "nm" ? 1000 / v.nm : k === "tex" ? v.tex : v.den / 9; return { steps: [`Converted through Tex = ${fmt(tex)}`], results: [R("Ne", 590.5412 / tex), R("Nm", 1000 / tex), R("Tex", tex), R("Denier", tex * 9)] }; } },
  { id: "epi-ppi", name: "Woven GSM from EPI / PPI", formula: "GSM = 23.25 × (EPI ÷ warp Ne × (1 + warp crimp) + PPI ÷ weft Ne × (1 + weft crimp))", inputs: [N("epi", "Ends per inch (EPI)"), N("ppi", "Picks per inch (PPI)"), N("warp", "Warp count (Ne)"), N("weft", "Weft count (Ne)"), P("c1", "Warp crimp"), P("c2", "Weft crimp")],
    run: (v) => { positive(v.warp, "Warp count"); positive(v.weft, "Weft count"); const a = 23.249 * v.epi / v.warp * (1 + v.c1 / 100), b = 23.249 * v.ppi / v.weft * (1 + v.c2 / 100); return { steps: [`Warp = ${fmt(a)} g/m²`, `Weft = ${fmt(b)} g/m²`], results: [R("Estimated grey GSM", a + b)] }; } },
  { id: "cpi-wpi", name: "Knit CPI / WPI", formula: "WPI = wales counted ÷ width (inch); CPI = courses counted ÷ length (inch); stitch density = CPI × WPI", inputs: [N("wales", "Wales counted"), L("wd", "Width counted over", "inch"), N("courses", "Courses counted"), L("l", "Length counted over", "inch")],
    run: (v) => { positive(v.wd, "Width"); positive(v.l, "Length"); const wpi = v.wales / (v.wd / 2.54), cpi = v.courses / (v.l / 2.54); return { steps: [`WPI = ${fmt(wpi)}`, `CPI = ${fmt(cpi)}`], results: [R("WPI", wpi), R("CPI", cpi), R("Stitch density per inch²", wpi * cpi)] }; } },
  { id: "stitch-length", name: "Knit stitch length", formula: "stitch length = unravelled yarn length ÷ number of wales; tightness factor = √Tex ÷ stitch length (mm)", inputs: [L("yarn", "Unravelled yarn length", "mm"), N("wales", "Wales in that length"), N("tex", "Yarn count (Tex)", { optional: true })],
    run: (v) => { positive(v.wales, "Wales"); const mm = v.yarn * 10 / v.wales; positive(mm, "Yarn length"); return { steps: [`${fmt(v.yarn * 10)} mm ÷ ${v.wales}`], results: [R("Stitch length", mm, "mm"), ...(v.tex != null ? [R("Tightness factor", Math.sqrt(v.tex) / mm)] : [])] }; } },
  { id: "shrinkage", name: "Shrinkage", formula: "shrinkage % = (before − after) ÷ before × 100; cutting dimension = required finished size ÷ (1 − shrinkage)", inputs: [L("b", "Before wash"), L("a", "After wash"), L("t", "Required finished size", "cm", { optional: true })],
    run: (v) => { positive(v.b, "Before"); const s = (v.b - v.a) / v.b * 100; return { steps: [`(${fmt(v.b)} − ${fmt(v.a)}) ÷ ${fmt(v.b)} × 100 = ${fmt(s)}%`], results: [R("Shrinkage (negative means growth)", s, "%"), ...(v.t != null ? [R("Pattern dimension", v.t / (1 - below100(s, "Shrinkage") / 100), "cm")] : [])] }; } },
  { id: "marker", name: "Marker efficiency", formula: "efficiency = total pattern area ÷ (marker length × marker width) × 100", inputs: [N("area", "Total pattern area in marker (cm²)"), L("l", "Marker length", "m"), L("wd", "Marker width", "inch"), N("pcs", "Garments in marker")],
    run: (v) => { const m = v.l * v.wd; positive(m, "Marker size"); positive(v.pcs, "Garments"); const e = v.area / m * 100; if (e > 100) throw new Error("Pattern area is larger than the marker."); return { steps: [`Marker area = ${fmt(m)} cm²`], results: [R("Efficiency", e, "%"), R("Marker length per garment", v.l / 100 / v.pcs, "m")] }; } },
  { id: "wastage", name: "Fabric wastage", formula: "wastage % of issued = (issued − used in garments) ÷ issued × 100; on net = difference ÷ used × 100", inputs: [W("i", "Fabric issued", "kg"), W("u", "Fabric used in garments", "kg")],
    run: (v) => { positive(v.i, "Issued"); positive(v.u, "Used"); if (v.u > v.i) throw new Error("Used fabric cannot exceed issued fabric."); const d = v.i - v.u; return { steps: [`Difference = ${fmt(d / 1000)} kg`], results: [R("Wastage % of issued", d / v.i * 100, "%"), R("Allowance % on net", d / v.u * 100, "%")] }; } },
  { id: "size-ratio", name: "Size ratio breakdown", formula: "size quantity = total × size ratio ÷ sum of ratios; remainders go to the largest fractions", inputs: [{ key: "sizes", label: "Sizes, comma separated (S,M,L,XL)", dim: "list" }, { key: "ratio", label: "Ratios in the same order (1,2,2,1)", dim: "list" }, N("qty", "Total quantity (pieces)")],
    run: (v, t) => { const sizes = t.sizes.split(",").map((x) => x.trim()).filter(Boolean), r = t.ratio.split(",").map((x) => Number(x.trim()));
      if (!sizes.length || sizes.length !== r.length || r.some((x) => !(x >= 0))) throw new Error("Give one ratio for each size."); const total = r.reduce((a, b) => a + b, 0); positive(total, "Ratios"); if (!Number.isInteger(v.qty)) throw new Error("Quantity must be a whole number.");
      const exact = r.map((x) => v.qty * x / total), q = exact.map(Math.floor); let left = v.qty - q.reduce((a, b) => a + b, 0);
      for (const i of exact.map((x, i) => [x - q[i], i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).map((x) => x[1])) if (left-- > 0) q[i]++;
      return { steps: [`Sum of ratios = ${total}`, ...sizes.map((s, i) => `${s}: ${v.qty} × ${r[i]} ÷ ${total} = ${fmt(exact[i])}`)], results: sizes.map((s, i) => R(s, q[i], "pcs")) }; } },
  { id: "requirement", name: "Order fabric requirement", formula: "total = consumption per dozen × quantity ÷ 12 × (1 + extra allowance)", inputs: [N("cons", "Consumption per dozen (in your unit: kg, m or yd)"), N("qty", "Order quantity (pieces)"), P("w", "Extra allowance not already in consumption")],
    run: (v) => { const net = v.cons * v.qty / 12, g = wst(net, v.w); return { steps: [`Net = ${v.cons} × ${v.qty} ÷ 12 = ${fmt(net)}`, `With ${v.w}% = ${fmt(g)}`], results: [R("Total requirement (same unit as consumption)", g)] }; } },
  { id: "carton", name: "Carton and packing", formula: "cartons = round up(quantity ÷ pieces per carton); CBM = L × W × H (m) × cartons", inputs: [N("qty", "Order quantity"), N("per", "Pieces per carton"), L("l", "Carton length"), L("wd", "Carton width"), L("h", "Carton height"), W("gm", "Garment weight packed"), W("c", "Empty carton weight", "kg")],
    run: (v) => { positive(v.per, "Pieces per carton"); const n = Math.ceil(v.qty / v.per), cbm = v.l * v.wd * v.h / 1e6 * n, net = v.qty * v.gm / 1000, gross = net + n * v.c / 1000; return { steps: [`Cartons = round up(${v.qty} ÷ ${v.per}) = ${n}`, `Last carton holds ${v.qty - (n - 1) * v.per} pcs`], results: [R("Cartons", n), R("Total volume", cbm, "CBM"), R("Net weight", net, "kg"), R("Gross weight", gross, "kg")] }; } },
  { id: "convert", name: "Unit converter", formula: "Converts one length or one weight into all supported units.", inputs: [L("len", "Length", "m", { optional: true }), W("wt", "Weight", "kg", { optional: true })],
    run: (v) => { const results = [...(v.len != null ? Object.entries(UNITS.length).map(([u, k]) => R("Length", v.len / k, u)) : []), ...(v.wt != null ? Object.entries(UNITS.weight).map(([u, k]) => R("Weight", v.wt / k, u)) : [])]; if (!results.length) throw new Error("Enter a length or a weight."); return { steps: [], results }; } },
];

export type Entry = Record<string, { value: string; unit?: string }>;
export function calculate(id: string, entry: Entry): Out & { used: string[] } {
  const c = CALCULATORS.find((x) => x.id === id);
  if (!c) throw new Error("Unknown calculator.");
  const v: Record<string, number> = {}, t: Record<string, string> = {}, used: string[] = [];
  for (const i of c.inputs) {
    const raw = String(entry[i.key]?.value ?? "").trim().slice(0, 300);
    if (!raw) { if (i.optional) continue; throw new Error(`${i.label} is required.`); }
    const unit = entry[i.key]?.unit || i.unit;
    if (i.dim === "list") t[i.key] = raw;
    else {
      const n = Number(raw);
      if (!/^\d+(\.\d+)?$/.test(raw) || !Number.isFinite(n)) throw new Error(`${i.label} must be a non-negative number.`);
      if (i.dim === "length" || i.dim === "weight") { const k = UNITS[i.dim][unit!]; if (!k) throw new Error(`Unknown unit for ${i.label}.`); v[i.key] = n * k; } else v[i.key] = n;
    }
    used.push(`${i.label}: ${raw}${i.dim === "length" || i.dim === "weight" ? " " + unit : i.dim === "percent" ? "%" : ""}`);
  }
  return { ...c.run(v, t), used };
}
