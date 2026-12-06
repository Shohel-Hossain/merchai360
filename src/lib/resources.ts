/** Declarative definitions for the record screens (list, search, form, validation). */
export type Ref = "buyer" | "supplier" | "order" | "user" | "techPack";
export type FieldSpec = { name: string; label: string; type: "text" | "textarea" | "email" | "int" | "decimal" | "date" | "currency" | "select" | "ref"; required?: boolean; options?: readonly string[]; ref?: Ref; list?: boolean; wide?: boolean };
export type Resource = { model: "buyer" | "supplier" | "order" | "sample" | "quotation" | "booking" | "letterOfCredit"; title: string; one: string; fields: FieldSpec[]; search: string[]; titleField: string };

export const ORDER_STATUS = ["NEW", "CONFIRMED", "IN_PRODUCTION", "SHIPPED", "CLOSED", "CANCELLED"] as const;
export const SAMPLE_TYPES = ["DEVELOPMENT", "PROTO", "FIT", "SIZE_SET", "PP", "TOP", "SHIPMENT", "PHOTO"] as const;
export const SAMPLE_STATUS = ["REQUESTED", "IN_PROGRESS", "SUBMITTED", "APPROVED", "REJECTED"] as const;
export const MATERIALS = ["YARN", "FABRIC", "TRIM", "ACCESSORY", "PACKAGING"] as const;
export const LC_STATUS = ["OPEN", "USED", "CANCELLED"] as const;
export const BOOKING_STATUS = ["REQUISITION", "BOOKED", "PARTIAL", "IN_HOUSE", "CANCELLED"] as const;

const f = (name: string, label: string, type: FieldSpec["type"] = "text", o: Partial<FieldSpec> = {}): FieldSpec => ({ name, label, type, ...o });
const contact = [f("country", "Country", "text", { list: true }), f("contactPerson", "Contact persons", "text", { list: true }), f("email", "Email addresses", "text", { list: true }), f("phone", "Phone"), f("productCategories", "Product categories", "text", { list: true })];

export const RESOURCES: Record<string, Resource> = {
  buyers: { model: "buyer", title: "Buyers", one: "buyer", titleField: "name", search: ["name", "country", "contactPerson", "email"], fields: [
    f("name", "Company name", "text", { required: true, list: true }), ...contact, f("requirements", "Buying requirements", "textarea", { wide: true }), f("communication", "Communication history", "textarea", { wide: true })] },
  suppliers: { model: "supplier", title: "Suppliers", one: "supplier", titleField: "name", search: ["name", "country", "productCategories"], fields: [
    f("name", "Company name", "text", { required: true, list: true }), ...contact, f("leadTimeDays", "Lead time (days)", "int", { list: true }), f("rating", "Rating (1 to 5)", "int", { list: true }), f("performance", "Performance record", "textarea", { wide: true })] },
  orders: { model: "order", title: "Orders", one: "order", titleField: "internalNo", search: ["internalNo", "buyerPo", "styleNo", "factory"], fields: [
    f("internalNo", "Internal order no.", "text", { required: true, list: true }), f("buyerId", "Buyer", "ref", { ref: "buyer", required: true, list: true }), f("buyerPo", "Buyer PO no.", "text", { required: true, list: true }), f("styleNo", "Style no.", "text", { required: true, list: true }),
    f("productCategory", "Product category"), f("productType", "Product type", "select", { options: ["KNIT", "WOVEN", "SWEATER"], required: true }), f("unitPrice", "Unit price", "decimal", { required: true }), f("currency", "Currency", "currency", { required: true }),
    f("orderDate", "Order date", "date", { required: true }), f("deliveryDate", "Delivery date", "date"), f("shipmentDate", "Shipment date", "date", { required: true, list: true }), f("shippedDate", "Actually shipped on", "date"),
    f("factory", "Factory"), f("merchandiserId", "Merchandiser", "ref", { ref: "user" }), f("status", "Status", "select", { options: ORDER_STATUS, required: true, list: true }), f("techPackId", "Tech pack", "ref", { ref: "techPack" }), f("notes", "Notes", "textarea", { wide: true })] },
  samples: { model: "sample", title: "Samples", one: "sample", titleField: "styleNo", search: ["styleNo", "comments"], fields: [
    f("styleNo", "Style no.", "text", { required: true, list: true }), f("type", "Sample type", "select", { options: SAMPLE_TYPES, required: true, list: true }), f("orderId", "Order", "ref", { ref: "order", list: true }), f("status", "Approval status", "select", { options: SAMPLE_STATUS, required: true, list: true }),
    f("requiredDate", "Required by", "date", { list: true }), f("submittedDate", "Submitted on", "date", { list: true }), f("decisionDate", "Decision on", "date"), f("revision", "Revision", "int", { required: true, list: true }), f("ownerId", "Responsible person", "ref", { ref: "user", list: true }), f("comments", "Comments", "textarea", { wide: true })] },
  quotations: { model: "quotation", title: "Quotations", one: "quotation", titleField: "item", search: ["item", "notes"], fields: [
    f("item", "Item (use the same name to compare)", "text", { required: true, list: true }), f("supplierId", "Supplier", "ref", { ref: "supplier", required: true, list: true }), f("materialType", "Material", "select", { options: MATERIALS, required: true }),
    f("price", "Price", "decimal", { required: true, list: true }), f("currency", "Currency", "currency", { required: true, list: true }), f("unit", "Per unit", "text", { required: true, list: true }), f("moq", "MOQ"), f("leadTimeDays", "Lead time (days)", "int", { list: true }), f("validUntil", "Valid until", "date", { list: true }), f("notes", "Notes", "textarea", { wide: true })] },
  bookings: { model: "booking", title: "Bookings & requisitions", one: "booking", titleField: "item", search: ["item", "notes"], fields: [
    f("orderId", "Order", "ref", { ref: "order", required: true, list: true }), f("materialType", "Material", "select", { options: MATERIALS, required: true, list: true }), f("item", "Item", "text", { required: true, list: true }), f("supplierId", "Supplier", "ref", { ref: "supplier", list: true }),
    f("requiredQty", "Required quantity", "decimal", { required: true, list: true }), f("bookedQty", "Booked quantity", "decimal", { required: true, list: true }), f("receivedQty", "Received (in-house)", "decimal", { required: true, list: true }), f("unit", "Unit", "text", { required: true, list: true }),
    f("price", "Price per unit", "decimal"), f("currency", "Currency", "currency"), f("status", "Status", "select", { options: BOOKING_STATUS, required: true, list: true }), f("bookingDate", "Booking date", "date"), f("expectedDate", "Expected in-house", "date", { list: true }), f("notes", "Notes", "textarea", { wide: true })] },
  lcs: { model: "letterOfCredit", title: "Letters of credit", one: "LC", titleField: "lcNo", search: ["lcNo", "bank", "notes"], fields: [
    f("lcNo", "LC number", "text", { required: true, list: true }), f("orderId", "Order", "ref", { ref: "order", list: true }), f("bank", "Issuing bank", "text", { list: true }), f("currency", "Currency", "currency", { required: true, list: true }), f("amount", "Amount", "decimal", { required: true, list: true }),
    f("issueDate", "Issue date", "date"), f("latestShipment", "Latest shipment date", "date", { required: true, list: true }), f("expiryDate", "Expiry date", "date", { required: true, list: true }), f("status", "Status", "select", { options: LC_STATUS, required: true, list: true }), f("notes", "Notes (terms, documents required)", "textarea", { wide: true })] },
};
export const DEFAULTS: Record<string, string> = { status: "", revision: "1", bookedQty: "0", receivedQty: "0" };
export const pretty = (s: string) => s.replace(/_/g, " ");
