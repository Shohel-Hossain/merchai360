/** Canonical specification keys. Extraction, missing-information rules and version comparison all use these. */
export const FIELD_CATALOG = [
  { key: "buyer_name", section: "General", label: "Buyer name", required: "HIGH" },
  { key: "style_number", section: "General", label: "Style number", required: "HIGH" },
  { key: "product_description", section: "General", label: "Product description", required: "HIGH" },
  { key: "season", section: "General", label: "Season", required: "LOW" },
  { key: "gender", section: "General", label: "Gender", required: "MEDIUM" },
  { key: "fabric_composition", section: "Fabric", label: "Fabric composition", required: "HIGH" },
  { key: "fabric_gsm", section: "Fabric", label: "Fabric GSM / weight", required: "HIGH" },
  { key: "fabric_construction", section: "Fabric", label: "Fabric construction", required: "HIGH" },
  { key: "color", section: "Colors & sizes", label: "Color", required: "HIGH" },
  { key: "size_range", section: "Colors & sizes", label: "Size range", required: "HIGH" },
  { key: "stitch_detail", section: "Construction", label: "Stitch detail", required: "MEDIUM" },
  { key: "print", section: "Embellishment", label: "Print requirement", required: null },
  { key: "embroidery", section: "Embellishment", label: "Embroidery requirement", required: null },
  { key: "accessory", section: "Accessories & labels", label: "Accessory detail", required: null },
  { key: "label_spec", section: "Accessories & labels", label: "Label specification", required: "MEDIUM" },
  { key: "packing", section: "Packing, washing & testing", label: "Packing instruction", required: "MEDIUM" },
  { key: "washing", section: "Packing, washing & testing", label: "Washing instruction", required: "MEDIUM" },
  { key: "testing", section: "Packing, washing & testing", label: "Testing requirement", required: "MEDIUM" },
  { key: "other", section: "Other", label: "Other", required: null },
] as const;

export type FieldKey = (typeof FIELD_CATALOG)[number]["key"];
export const FIELD_KEYS = FIELD_CATALOG.map((f) => f.key) as [FieldKey, ...FieldKey[]];
export const fieldDef = (key: string) => FIELD_CATALOG.find((f) => f.key === key) ?? FIELD_CATALOG[FIELD_CATALOG.length - 1];
/** Keys where one subject must have exactly one value, so two different values are a conflict. */
export const SINGLE_VALUED = new Set(["buyer_name", "style_number", "season", "gender", "fabric_composition", "fabric_gsm", "fabric_construction", "size_range"]);
