/** Turns spreadsheet rows into orders. Pure: nothing is saved here, and every rejected row says why. */
import { parseDate, iso } from "./dates";
import { ORDER_STATUS } from "./resources";
import type { Value } from "./sheets";

export const COLUMNS = ["Order no", "Buyer", "Buyer PO", "Style no", "Product type", "Unit price", "Currency", "Order date", "Shipment date", "Color", "Size", "Quantity", "Status", "Factory"] as const;
const REQUIRED = ["Order no", "Buyer", "Buyer PO", "Style no", "Unit price", "Currency", "Order date", "Shipment date", "Quantity"];
export type ImportOrder = { internalNo: string; buyer: string; buyerPo: string; styleNo: string; productType: "KNIT" | "WOVEN" | "SWEATER"; unitPrice: string; currency: string; orderDate: string; shipmentDate: string; status: (typeof ORDER_STATUS)[number]; factory: string; quantity: number; breakdown: { color: string; sizes: { size: string; qty: number }[] }[] };
export type Plan = { orders: ImportOrder[]; errors: string[] };

/** Accepts 2027-01-31, or day first as written in Bangladesh: 31/01/2027. */
function date(raw: string, label: string) {
  const m = raw.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  const d = parseDate(m ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : raw, label);
  if (!d) throw new Error(`${label} is required.`);
  return iso(d);
}

export function planImport(rows: Value[][], maxOrders = 200): Plan {
  const norm = (v: unknown) => String(v ?? "").trim().toLowerCase().replace(/[^a-z]/g, "");
  const head = (rows[0] ?? []).map(norm), at = (name: string) => head.indexOf(norm(name));
  const missing = REQUIRED.filter((c) => at(c) < 0);
  if (missing.length) return { orders: [], errors: [`The first row needs these column names: ${missing.join(", ")}. Download the template to see the layout.`] };
  const orders = new Map<string, ImportOrder>(), bad = new Set<string>(), errors: string[] = [];
  rows.slice(1).forEach((r, i) => {
    const get = (name: string, max = 100) => (at(name) < 0 ? "" : String(r[at(name)] ?? "").trim().slice(0, max));
    if (!r.some((v) => String(v ?? "").trim())) return;
    const key = get("Order no").toLowerCase();
    try {
      for (const c of REQUIRED) if (!get(c)) throw new Error(`${c} is empty.`);
      const unitPrice = get("Unit price").replace(/,/g, ""), currency = get("Currency").toUpperCase(), qty = Number(get("Quantity").replace(/,/g, ""));
      if (!/^\d{1,12}(\.\d{1,4})?$/.test(unitPrice)) throw new Error("Unit price must be a number with up to 4 decimals.");
      if (!/^[A-Z]{3}$/.test(currency)) throw new Error("Currency must be a 3-letter code such as USD.");
      if (!Number.isInteger(qty) || qty <= 0 || qty > 10_000_000) throw new Error("Quantity must be a whole number above 0.");
      const productType = (get("Product type").toUpperCase() || "KNIT") as ImportOrder["productType"];
      if (!["KNIT", "WOVEN", "SWEATER"].includes(productType)) throw new Error("Product type must be Knit, Woven or Sweater.");
      const status = (get("Status").toUpperCase().replace(/\s+/g, "_") || "NEW") as ImportOrder["status"];
      if (!["NEW", "CONFIRMED", "IN_PRODUCTION"].includes(status)) throw new Error("Status must be New, Confirmed or In production.");
      const o: ImportOrder = { internalNo: get("Order no"), buyer: get("Buyer"), buyerPo: get("Buyer PO"), styleNo: get("Style no"), productType, unitPrice, currency, orderDate: date(get("Order date"), "Order date"), shipmentDate: date(get("Shipment date"), "Shipment date"), status, factory: get("Factory"), quantity: 0, breakdown: [] };
      if (o.shipmentDate < o.orderDate) throw new Error("Shipment date is before the order date.");
      const have = orders.get(key);
      if (have) for (const k of ["buyer", "buyerPo", "styleNo", "unitPrice", "currency", "shipmentDate"] as const) if (have[k].toLowerCase() !== o[k].toLowerCase()) throw new Error(`Rows of order ${o.internalNo} disagree on ${k}.`);
      const target = have ?? o, color = get("Color", 80) || "Assorted", size = get("Size", 20) || "ALL";
      const c = target.breakdown.find((x) => x.color === color) ?? (target.breakdown.push({ color, sizes: [] }), target.breakdown.at(-1)!);
      const s = c.sizes.find((x) => x.size === size);
      if (s) s.qty += qty; else c.sizes.push({ size, qty });
      if (target.breakdown.length > 100 || c.sizes.length > 40) throw new Error("Too many colors or sizes in one order.");
      target.quantity += qty;
      orders.set(key, target);
    } catch (e) { bad.add(key); errors.push(`Row ${i + 2}: ${(e as Error).message}`); }
  });
  // An order with any faulty row is held back whole, so no order arrives with part of its quantity.
  for (const k of bad) orders.delete(k);
  if (orders.size > maxOrders) return { orders: [], errors: [`One file can hold ${maxOrders} orders at most.`] };
  return { orders: [...orders.values()], errors: errors.slice(0, 50) };
}
