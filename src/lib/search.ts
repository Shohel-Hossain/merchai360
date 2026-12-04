import { db } from "./db";
export async function search(q: string, orgId: string, seeRestricted: boolean) {
  const has = { contains: q.slice(0, 100), mode: "insensitive" as const };
  const [orders, buyers, suppliers, packs, samples, sheets, docs, drafts] = await Promise.all([
    db.order.findMany({ where: { orgId, OR: [{ internalNo: has }, { buyerPo: has }, { styleNo: has }] }, take: 8 }),
    db.buyer.findMany({ where: { orgId, name: has }, take: 8 }), db.supplier.findMany({ where: { orgId, name: has }, take: 8 }),
    db.techPack.findMany({ where: { orgId, OR: [{ styleNumber: has }, { title: has }] }, take: 8, include: { versions: { orderBy: { versionNo: "desc" }, take: 1, select: { id: true } } } }),
    db.sample.findMany({ where: { orgId, styleNo: has }, take: 8 }), db.costSheet.findMany({ where: { orgId, styleNo: has }, take: 8 }),
    db.document.findMany({ where: { orgId, ...(seeRestricted ? {} : { restricted: false }), OR: [{ title: has }, { tags: has }, { fileName: has }] }, take: 8, select: { id: true, title: true, versionNo: true } }),
    db.emailDraft.findMany({ where: { orgId, subject: has }, take: 8 }),
  ]);
  return [
    ...orders.map((x) => ({ label: `Order ${x.internalNo} · ${x.styleNo} · PO ${x.buyerPo}`, href: `/orders/${x.id}` })),
    ...buyers.map((x) => ({ label: `Buyer ${x.name}`, href: `/buyers/${x.id}` })), ...suppliers.map((x) => ({ label: `Supplier ${x.name}`, href: `/suppliers/${x.id}` })),
    ...packs.filter((x) => x.versions[0]).map((x) => ({ label: `Tech pack ${x.styleNumber} · ${x.title}`, href: `/versions/${x.versions[0].id}` })),
    ...samples.map((x) => ({ label: `Sample ${x.styleNo} · ${x.type.replace("_", " ")}`, href: `/samples/${x.id}` })), ...sheets.map((x) => ({ label: `Costing ${x.styleNo} (${x.currency})`, href: `/costing/${x.id}` })),
    ...docs.map((x) => ({ label: `Document ${x.title} v${x.versionNo}`, href: `/documents?q=${encodeURIComponent(x.title)}` })), ...drafts.map((x) => ({ label: `Email draft ${x.subject}`, href: `/email?draft=${x.id}` })),
  ];
}
