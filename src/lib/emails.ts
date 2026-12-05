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
] as const).map(([id, name, subject, body]) => ({ id, name, subject, body: `Dear [Name],\n\n${body}\n\nBest regards,\n[Your name]` }));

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
