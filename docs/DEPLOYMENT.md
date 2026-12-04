# Deployment (Vercel + managed PostgreSQL)
1. Create a PostgreSQL database (Neon, Supabase, RDS or similar).
2. From your machine, with its connection string in `.env`: `npm run db:migrate`.
3. Import the repository into Vercel. Set `DATABASE_URL` (use the pooled string), `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL` and `MAX_UPLOAD_MB=4` (Vercel limits request bodies to about 4.5 MB).
4. Deploy. Create the first real organization (do not seed demo accounts in production):
   `ORG_NAME="Your Co" ADMIN_EMAIL=you@example.com ADMIN_PASSWORD='a long password' npx tsx scripts/create-admin.ts`

## Long analyses
Extraction runs after the response inside the same function (`maxDuration` 300 s; check your Vercel plan allows it). For larger volumes, move `runExtraction` to a job queue.

## Self-hosting
`npm ci && npm run build && npm run db:migrate && npm start`, behind HTTPS. Session cookies require HTTPS in production.

## Backups
Everything, including uploaded files, is in PostgreSQL. Enable the provider's point-in-time recovery, or schedule `pg_dump -Fc "$DATABASE_URL" > backup.dump`, and test a restore with `pg_restore`.

## Data sent to the AI provider
Analyzed files are sent to the Anthropic API and each analysis is billed to your key. Check buyer confidentiality terms first.
