# MerchAI 360: Tech Pack Analyzer

First delivered module of MerchAI 360 (Module 04), with the parts it needs: sign-in, roles, organizations, audit log and a BOM built from confirmed tech pack data.

## What works
- Upload PDF (including scanned), DOCX, XLSX, JPG, PNG
- Claude extraction into specifications, measurements, BOM entries, missing/conflict issues and buyer questions
- Page/location and quoted source per entry; quotes are checked against the file's text where it has one
- Review: edit, confirm, reject, add by hand; manager approval locks a version
- Automatic missing-information and conflict checks (no AI needed)
- Version comparison with measurement differences and tolerance flags
- BOM with deterministic requirement/value calculation, approval and revision history
- Preliminary costing input sheet; Excel (with formulas) and PDF export
- Buyer question list and a copyable email draft (nothing is ever sent)

## Not built yet
Dashboard, costing engine, consumption calculators, Email Studio, Copilot, orders, TNA, samples, fabric & trims, Excel assistant, reports, document library, buyer/supplier CRM. OpenAI and Gemini adapters (the interface is in `src/lib/ai/provider.ts`).
The 12-step demonstration workflow in the specification therefore covers only: upload, extract, review, BOM.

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

## Demo accounts (seed only)
Password for all: `Demo-Pass-2026!`

| Email | Role |
|---|---|
| admin@demo.merchai360.test | Admin |
| manager@demo.merchai360.test | Manager (approves) |
| merchandiser@demo.merchai360.test | Merchandiser |
| viewer@demo.merchai360.test | Read only |

Seeded results are a prepared fixture, not AI output, and are labelled "Demo data" in the app.

## Demo walk-through
1. Sign in as merchandiser, open NV-KT-2417, version v1.
2. On Specifications, Measurements and BOM entries, use "Confirm all with a verified quote".
3. Body fabric weight is stated as both 180 and 200 GSM: reject one, confirm the other.
4. BOM tab: generate, enter order quantity, consumption, unit, wastage, price, currency.
5. Missing & conflicts: resolve high-severity issues with a note.
6. Sign in as manager and approve. Export Excel/PDF.
7. Open v2 and Compare versions.

## Tests
`npm test` runs calculation, unit, completeness, comparison, source-check, file and AI-client tests. The AI client is tested against a local stand-in server.

| Calculation case | Expected |
|---|---|
| 0.285 kg x 25,000 pcs x (1 + 5%) | 7481.25 kg |
| 7481.25 kg x 6.40 USD | 47880.00 USD |
| 0.1 x 3 pcs x price 0.2 | 0.06 (no floating point drift) |
| Wastage left blank | no result; "input required" |
| 10 in vs 26 cm | +0.6 cm |

## Verification status
- Unit tests, type check, production build and a browser run of the workflow were done against PostgreSQL 16.
- **No call to the real Claude API has been made** (no key was available). Test extraction on real tech packs and check results against the files before relying on it.
- `prisma/migrations/0001_init/migration.sql` was written to match `schema.prisma` without Prisma's migration engine (it could not be downloaded in the build environment). It applies cleanly and the app runs on it. Before your first schema change, run `npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma` against a migrated database to confirm there is no drift.

## Limits
- UI is hand-built with Tailwind; shadcn/ui and Recharts are not used in this module.
- Uploaded files are stored in PostgreSQL. For large volumes, move them to object storage.
- No malware scanning, password reset or two-factor sign-in yet.
- PDF export cannot draw Bangla or Chinese text (shown as "?"); Excel keeps it.
- Merged specifications from several files into one version are not supported.

See `docs/DEPLOYMENT.md` and `docs/API.md`.
