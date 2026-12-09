export const TEMPLATES: { id: string; name: string; subject: string; body: string }[] = ([
  ["intro", "Initial buyer introduction", "Introduction: [Our company]", "We are [Our company], a [product type] manufacturer based in [location]. Our monthly capacity is [capacity] and our main products are [products].\n\nWe would welcome the opportunity to work on your upcoming programmes. Please let us know a convenient time to discuss."],
  ["costing", "Costing submission", "Price quotation: Style [style no]", "Please find our price for style [style no] below.\n\nFOB: [price] [currency] per piece\nQuantity basis: [quantity]\nFabric: [fabric]\nLead time: [lead time]\nPrice validity: [date]\n\nWe look forward to your feedback."],
  ["negotiation", "Price negotiation", "Re: Price for style [style no]", "Thank you for your target price of [target] for style [style no].\n\nAfter reviewing our costing, our best price is [price], based on [conditions]. We could consider [option] to move closer to your target.\n\nPlease let us know your view."],
  ["confirmation", "Order confirmation", "Order confirmation: PO [PO no]", "We are pleased to confirm PO [PO no] for style [style no].\n\nQuantity: [quantity]\nUnit price: [price]\nShipment date: [date]\n\nWe will share the time and action calendar shortly."],
  ["sample", "Sample submission", "[Sample type] sample sent: Style [style no]", "We have dispatched the [sample type] sample for style [style no] by [courier], tracking number [number].\n\nPlease share your comments by [date] so that we can keep the schedule."],
  ["sample-followup", "Sample approval follow-up", "Follow-up: [Sample type] approval, style [style no]", "This is a gentle follow-up on the [sample type] sample for style [style no] sent on [date]. Your approval is needed by [date] to protect the shipment date."],
  ["labdip", "Lab dip submission", "Lab dip submission: Style [style no]", "We have sent lab dips for [colors] for style [style no] via [courier], tracking [number]. Please advise the approved options."],
  ["fabric", "Fabric approval", "Fabric approval request: Style [style no]", "Please find the fabric details for approval.\n\nComposition: [composition]\nConstruction: [construction]\nGSM: [GSM]\n\nWe need your approval by [date] to start bulk."],
  ["trims", "Trims approval", "Trims approval request: Style [style no]", "We have submitted the trim card for style [style no]. Kindly approve or comment by [date]."],
  ["production", "Production update", "Production update: PO [PO no]", "Current status of PO [PO no]:\n\nCutting: [qty]\nSewing: [qty]\nFinishing: [qty]\nPacking: [qty]\n\nPlanned ex-factory date: [date]."],
  ["shipment", "Shipment update", "Shipment details: PO [PO no]", "PO [PO no] has been handed over to [forwarder] on [date].\n\nQuantity: [quantity]\nCartons: [cartons]\nETD: [date]\nETA: [date]\n\nShipping documents will follow."],
  ["delay", "Delay notification", "Important: schedule delay on PO [PO no]", "We regret to inform you of a delay on PO [PO no] caused by [reason].\n\nOriginal date: [date]\nRevised date: [date]\nRecovery actions: [actions]\n\nPlease let us know if this is acceptable."],
  ["extension", "Delivery extension request", "Extension request: PO [PO no]", "We request an extension of the shipment date for PO [PO no] from [date] to [date] due to [reason]. We appreciate your understanding."],
  ["payment", "Payment follow-up", "Payment follow-up: Invoice [invoice no]", "Our records show invoice [invoice no] for [amount], due on [date], is still open. Could you please confirm the payment status?"],
  ["complaint", "Complaint response", "Re: Your concern regarding PO [PO no]", "Thank you for raising your concern about [issue]. We take it seriously and are investigating. We will share our findings and corrective action by [date]."],
  ["quality", "Quality issue clarification", "Quality clarification: Style [style no]", "Regarding the reported [defect] on style [style no]: our inspection shows [finding]. Corrective action: [action]. Please share photos and affected quantities if available."],
  ["meeting", "Meeting confirmation", "Meeting confirmation: [date]", "This is to confirm our meeting on [date] at [time] ([time zone]) via [venue or link]. Agenda: [agenda]."],
  ["quote-followup", "Quotation follow-up", "Follow-up: Quotation for style [style no]", "We sent our price for style [style no] on [date]. Could you please let us know if you need any clarification or have feedback? Our quotation remains valid until [date]."],
  ["price-revision", "Price revision notice", "Price revision: Style [style no]", "Due to [reason, e.g. a change in fabric price], we need to revise our price for style [style no] from [old price] to [new price] per piece.\n\nWe have attached the supporting breakdown. We would be glad to discuss this with you before [date]."],
  ["po-revision", "Revised PO confirmation", "Revised PO confirmation: PO [PO no]", "We confirm the revised PO [PO no] for style [style no] with the following changes:\n\nQuantity: [quantity]\nUnit price: [price]\nShipment date: [date]\nOther changes: [changes]\n\nPlease confirm that this matches your revision."],
  ["po-query", "PO clarification", "Clarification needed: PO [PO no]", "Before we proceed with PO [PO no], we need your confirmation on the following points:\n\n1. [question]\n2. [question]\n\nOur planning is on hold for these items until we hear from you."],
  ["tech-pack-query", "Tech pack clarification", "Questions on tech pack: Style [style no]", "We reviewed the tech pack for style [style no], version [version]. Please clarify the following:\n\n1. [question, with page number]\n2. [question, with page number]\n\nWe need your reply by [date] to protect the sample schedule."],
  ["pp-sample", "Pre-production sample submission", "Pre-production sample sent: Style [style no]", "We have dispatched the pre-production sample for style [style no] by [courier], tracking [number]. It is made with bulk fabric and approved trims.\n\nWe will start bulk cutting after your approval. Please send your comments by [date]."],
  ["sample-comments", "Reply to sample comments", "Re: Sample comments, style [style no]", "Thank you for your comments on the [sample type] sample for style [style no]. We will act as follows:\n\n1. [comment]: [our action]\n2. [comment]: [our action]\n\nThe corrected sample will be sent by [date]."],
  ["pp-meeting", "Pre-production meeting", "Pre-production meeting: PO [PO no]", "We propose a pre-production meeting for PO [PO no], style [style no], on [date] at [time] ([time zone]) via [venue or link].\n\nAgenda: approved samples and comments, fabric and trim status, production plan, quality plan, packing.\n\nPlease confirm the attendees from your side."],
  ["tna-share", "Time and action calendar", "TNA calendar: PO [PO no]", "Please find attached the time and action calendar for PO [PO no], style [style no]. The key dates are:\n\nFabric in-house: [date]\nCutting start: [date]\nInline inspection: [date]\nFinal inspection: [date]\nShipment: [date]\n\nWe will update you on any change."],
  ["inspection", "Inspection request", "Inspection request: PO [PO no]", "Production of PO [PO no] will be ready for the [inline or final] inspection on [date]. Please arrange your inspector and let us know the inspection standard (for example AQL [level]).\n\nShipment date: [date]."],
  ["inspection-result", "Inspection result and action", "Inspection result: PO [PO no]", "Thank you for the [inline or final] inspection on [date]. The result was [result]. The main findings were [findings].\n\nOur corrective action: [action]. We propose re-inspection on [date]."],
  ["booking", "Shipment booking request", "Booking request: PO [PO no]", "Please arrange the booking for PO [PO no].\n\nQuantity: [quantity]\nCartons: [cartons]\nGross weight: [weight]\nCBM: [cbm]\nCargo ready date: [date]\nPort of loading: [port]\nDestination: [destination]"],
  ["docs-dispatch", "Shipping documents", "Shipping documents: PO [PO no], invoice [invoice no]", "Please find attached the shipping documents for PO [PO no]:\n\n- Commercial invoice [invoice no]\n- Packing list\n- [Bill of lading or airway bill no]\n- [Other documents]\n\nPlease confirm receipt."],
  ["lc-amendment", "LC amendment request", "LC amendment request: LC [LC no]", "On checking LC [LC no] we found points that do not match the PO or our ability to comply:\n\n1. [clause]: requested change [change]\n2. [clause]: requested change [change]\n\nPlease arrange the amendment through your bank before [date] so that shipment is not affected."],
  ["supplier-rfq", "Supplier quotation request", "Quotation request: [item]", "We would like a quotation for the following item:\n\nItem: [item]\nSpecification: [specification]\nQuantity: [quantity]\nRequired delivery: [date]\nDelivery to: [location]\n\nPlease include price, minimum order quantity, lead time and payment terms. We need your quotation by [date]."],
  ["supplier-order", "Supplier order", "Purchase order [PO no]: [item]", "We would like to place the following order:\n\nItem: [item]\nSpecification: [specification]\nQuantity: [quantity]\nPrice: [price] [currency] per [unit]\nDelivery date: [date]\n\nPlease confirm the order, price and delivery date in writing."],
  ["supplier-chase", "Supplier delivery follow-up", "Follow-up: delivery of [item], order [PO no]", "Our order [PO no] for [item] was due on [date] and we have not yet received [quantity]. This item is needed for production of PO [buyer PO no].\n\nPlease confirm the dispatch date and quantity by [date]."],
  ["supplier-quality", "Supplier quality claim", "Quality claim: [item], delivery [challan no]", "On inspection of [item] received on [date] we found [defect] in [quantity or percentage].\n\nWe attach photos and the inspection report. Please advise your proposal (replacement, credit or other) by [date]."],
  ["thanks", "Thank you after a meeting or visit", "Thank you: [meeting or visit]", "Thank you for your time on [date]. As discussed, the next steps are:\n\n1. [action], [owner], [date]\n2. [action], [owner], [date]\n\nPlease let us know if we missed anything."],
  ["visit", "Factory visit invitation", "Invitation to visit our factory", "We would like to invite you to visit our factory on [date]. You could see [sections, e.g. cutting, sewing, finishing, quality system].\n\nPlease tell us your visitors' names and arrival time so we can arrange the visit and compliance entry."],
] as const).map(([id, name, subject, body]) => ({ id, name, subject, body: `Dear [Name],\n\n${body}\n\nBest regards,\n[Your name]` }));

/** Groups for the template picker, in display order. A template not listed here falls under "Other". */
export const TEMPLATE_GROUPS: [string, string[]][] = [
  ["New business and price", ["intro", "costing", "quote-followup", "negotiation", "price-revision"]],
  ["Orders", ["confirmation", "po-revision", "po-query", "tech-pack-query", "tna-share"]],
  ["Samples and approvals", ["sample", "sample-followup", "sample-comments", "labdip", "fabric", "trims", "pp-sample", "pp-meeting"]],
  ["Production, inspection and shipping", ["production", "inspection", "inspection-result", "booking", "shipment", "docs-dispatch"]],
  ["Delays, quality and complaints", ["delay", "extension", "quality", "complaint"]],
  ["Payment and LC", ["payment", "lc-amendment"]],
  ["Suppliers", ["supplier-rfq", "supplier-order", "supplier-chase", "supplier-quality"]],
  ["Relationship", ["meeting", "thanks", "visit"]],
];

export const EMAIL_ACTIONS = {
  write: "Write a professional business email from these short instructions. The instructions may be in Bangla or Banglish; write the email in professional English. Start with a 'Subject:' line.",
  tone: "Rewrite this email in the requested tone, keeping every fact unchanged. Start with a 'Subject:' line.",
  grammar: "Correct grammar and spelling only. Keep meaning, tone, facts and structure. Return only the corrected email.",
  summarize: "Summarize this email conversation: key points, decisions, open questions, in short bullets.",
  subject: "Suggest five concise subject lines for this email, one per line.",
  actions: "List the action items in this buyer email: action, who, deadline (write 'not stated' if absent).",
  reply: "Draft a reply to the conversation below, following the instructions if given. Start with a 'Subject:' line.",
} as const;
export type EmailAction = keyof typeof EMAIL_ACTIONS;

/** Replaces [placeholders] (any capitalisation) for which a value is known. */
export const fillTemplate = (text: string, values: Record<string, string>) =>
  text.replace(/\[([^\]]+)\]/g, (all, key: string) => Object.entries(values).find(([k, v]) => v && k.toLowerCase() === key.toLowerCase())?.[1] ?? all);
