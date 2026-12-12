# Merchandising AI 360
AI workspace for garments merchandising: costing, consumption, tech pack analysis, BOM, orders, TNA, samples, materials, email, spreadsheets, reports, documents and buyer/supplier records. Next.js, TypeScript, Tailwind, Recharts, PostgreSQL, Prisma, Claude API.

## Modules
| Menu | What it does |
|---|---|
| Home page | Public introduction with logo and 3D illustrations, always shown first at `/`; the dashboard is at `/dashboard` |
| Dashboard | Live control room (refreshes every minute): order health (red/amber/green with reasons), today's actions with draft-email links, KPIs, order tracker, 12-week shipment plan, sample pipeline, workload, profitability, AI daily briefing, Excel action list |
| Follow-ups and import | Buyer and supplier chase messages written from records (WhatsApp, email, copy; never auto-sent); one-click "mark done"; 14-day calendar; orders imported from Excel/CSV with preview |
| Quality inspection | AQL plans (level II, lots 151 to 35,000; others typed from your chart), automatic pass/fail, final-inspection TNA tick, failure flags |
| Shipping | Draft packing list (cartons, CBM, weights) and commercial invoice from the order breakdown, PDF and Excel; LC register with shipment, expiry and value warnings |
| Costing checks | Margin at the order price shown on each order and flagged when below cost or target; one-click costing from an order (preset and tech-pack BOM); what-if quotes at 5 to 15% profit and price sensitivity; new costings start from an earlier costing (same buyer and product type, or chosen), with material prices filled from valid supplier quotations |
| Costing extras | Buyer quotation (PDF/Excel, price and spec only); alert when a booked price is above the costed price, with the new margin; saved calculator results go into a costing as a new draft version |
| Production | Daily cutting, sewing, finishing, packing and rejects; sewing-speed forecast (Fridays off); TNA ticks and delay flags |
| Automation rules | Sample plan and resubmissions, requisitions drafted from approved costing, material and order status; each rule can be switched off in Settings |
| Automation | A new order gets its TNA calendar; order status, bookings, samples and shipment tick matching TNA steps (matched by activity name, only when the step before is done; older data is caught up when the dashboard opens; reopened steps stay open). Never approves or sends anything |
| AI Copilot | Chat with an optional order or other record as context (needs API key) |
| Costing | Knit, woven, sweater sheets; fabric, trims, CM, wash/print/embroidery, commercial; per-line formulas; own exchange rates and rules; immutable versions, comparison, manager approval; Excel/PDF. A missing input blocks the totals |
| Consumption | 20 calculators and a unit converter with formula, steps, save and PDF/Excel export |
| Tech Pack | Upload PDF, DOCX, XLSX, image; Claude extraction with source quotes; review, confirm, approve, compare versions |
| BOM | Built from confirmed tech pack entries; requirement and value; approval and revisions |
| Orders | Color/size breakdown, revision history, duplication, attachments, activity log |
| TNA Calendar | Buyer templates, dates counted back from shipment, dependencies, Gantt, delay alerts |
| Samples, Fabric & Trims | Sample status and history; bookings, requisitions, in-house and shortage, quotation comparison |
| Email Studio | 17 templates, AI rewrite/Bangla to English/reply/summary, saved drafts, .eml, reminders. Nothing is sent by the app |
| Excel Assistant | Upload XLSX/CSV, find errors, clean, pivot, compare sheets, ask AI, export |
| Reports | 10 reports and an order summary, Excel and PDF |
| Documents | Categories, tags, versions, manager-only files |
| Buyers & Suppliers | Contacts, order, quotation, booking and email history |
| Also | Global search, Ctrl+K commands, quick actions, notifications, settings, roles, audit log, separate data per organization |

AI output is a draft. It never approves costing, changes specifications, submits orders or sends messages.

## Install
Needs Node.js 22+ and PostgreSQL 14+ (or Docker).

```bash
cp .env.example .env            # set DATABASE_URL and ANTHROPIC_API_KEY
docker compose up -d            # optional local PostgreSQL
npm install
npm run db:migrate
npm run db:seed                 # fictional demo data
npm run dev                     # http://localhost:3000
```

## Open guest access
Anyone can press "Open the app, no password". Visitors share a separate guest organization with fictional sample records, and can upload files and use AI within shared limits (per day: 30 uploads, 15 analyses, 100 AI requests, 30 per hour; 100 MB of files in total). They cannot approve, delete or manage users. Everything a guest enters or uploads is visible to every other guest, and AI use counts against your API key. Other organizations stay private. Set `GUEST_ACCESS=off` to close it.

## Demo accounts (seed only)
Password for all: `Demo-Pass-2026!`

| Email | Role |
|---|---|
| admin@demo.merchai360.test | Admin |
| manager@demo.merchai360.test | Manager (approves) |
| merchandiser@demo.merchai360.test | Merchandiser |
| viewer@demo.merchai360.test | Read only |

Seeded results are a prepared fixture, not AI output, and are labelled "Demo data" in the app.

## Demo walk-through (the 12 steps)
Sign in as merchandiser. Steps 3-4 and 8 call Claude and need `ANTHROPIC_API_KEY`; without a key, use the seeded tech pack NV-KT-2417.
1. Buyers & Suppliers: New buyer.
2. Orders: New order with a new style number (a style is recorded on its order, tech pack and costing).
3. Tech Pack: Upload `samples/NV-KT-2417-tech-pack-v2.pdf`.
4. Review the extracted entries, confirm or correct them, generate the BOM.
5. BOM tab: enter quantity, consumption, unit, wastage, price.
6. Consumption: Knit fabric consumption, save.
7. Costing: new sheet for the order, import the BOM version, enter the remaining inputs, save a version, submit. Sign in as manager to approve.
8. Email Studio: costing template, fill the placeholders, save, open in your mail app.
9. Orders: confirm the order (status), check the breakdown.
10. TNA: generate the calendar, update activities.
11. Samples: add a PP sample and record the approval.
12. Order page: Summary PDF or Excel.

The seed also holds three fictional orders with TNA, samples, bookings, quotations and a submitted costing.

## Tests
`npm test` runs 58 tests: every calculator, costing rules, TNA, spreadsheet tools, exports, units, tech pack checks, file handling and the AI client (against a local stand-in server).

| Calculation case | Expected |
|---|---|
| Knit: body 70, sleeve 22, allowance 8, 1/2 chest 53, allowance 3 cm, 180 GSM, 10% | 2.6611 kg/dozen |
| Costing: 3 kg/dz, 10% wastage, price 5 + dyeing 1 | 1.6500 USD/pc fabric |
| Plus CM 12/dz, commission 5% of FOB, profit 15% on FOB | FOB 3.3125 |
| BOM: 0.285 kg x 25,000 pcs x 1.05 | 7481.25 kg |
| Sweater: 453.59237 g garment, no loss | 12 lb/dozen |
| GSM: 1.8 g from 100 cm2 | 180 |
| Size ratio 1:1:1 of 100 pcs | 34 + 33 + 33 |
| Price left blank | no total; listed as missing |

## Verification status
- 58 unit tests, production build, and a scripted browser run through every menu (create/update flows, exports, viewer restrictions, cross-organization access, phone width) against PostgreSQL 16.
- **No call to the real Claude API has been made** (no key was available); AI features were exercised against a local stand-in. Check real extraction and writing quality before relying on it.
- The files in `prisma/migrations` were generated to match `schema.prisma` without Prisma's migration engine (it could not be downloaded in the build environment). They apply cleanly and the app runs on them. Before your first schema change, run `npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma` against a migrated database to check for drift.
- Calculator formulas, the standard TNA template and cost heads are starting points. Check them against your factory's rules.

## Not included / limits
- Claude and Gemini are connected; there is no OpenAI adapter (interface in `src/lib/ai/provider.ts`). No call to the real Gemini API has been made either.
- AI: set `GEMINI_API_KEY` (free tier available) or `ANTHROPIC_API_KEY`. With both, Claude is used unless `AI_PROVIDER=gemini`. Google may use free-tier content to improve its products, so do not send confidential buyer files on it.
- UI is hand-built with Tailwind, without shadcn/ui.
- Alerts show inside the app only; no email, SMS or scheduled reminders. Email goes out through your own mail app.
- Files are stored in PostgreSQL. No malware scanning, password reset or two-factor sign-in.
- PDF export cannot draw Bangla or Chinese text (shown as "?"); Excel keeps it.
- Excel Assistant reads up to 5,000 rows and 60 columns per sheet and does not keep cell styling.
- Document permissions are two levels: everyone in the organization, or managers only.

See `docs/DEPLOYMENT.md` and `docs/API.md`.
