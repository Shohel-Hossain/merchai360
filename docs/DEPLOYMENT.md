# Deployment (Vercel + managed PostgreSQL)
1. Create a PostgreSQL database (Neon, Supabase, RDS or similar).
2. Import the GitHub repository into Vercel. Set these environment variables:
   - `DATABASE_URL` (use a direct, non-pooled string if migrations fail on the pooled one)
   - `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL`, `MAX_UPLOAD_MB=4` (Vercel limits request bodies to about 4.5 MB)
   - `ORG_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` (10+ characters) for the first administrator
3. Deploy. The `vercel-build` script applies migrations and, only if the database has no organization yet, creates the administrator. Do not seed demo accounts in production.
4. Sign in, change the password under Settings, then delete `ADMIN_PASSWORD` from Vercel.
5. Domain: Vercel project, Settings, Domains, add your domain and create the DNS records Vercel shows at your registrar.

## Long analyses
Extraction runs after the response inside the same function (`maxDuration` 300 s; check your Vercel plan allows it). For larger volumes, move `runExtraction` to a job queue.

## Self-hosting
`npm ci && npm run build && npm run db:migrate && npm start`, behind HTTPS. Session cookies require HTTPS in production.

## Backups
Everything, including uploaded files, is in PostgreSQL. Enable the provider's point-in-time recovery, or schedule `pg_dump -Fc "$DATABASE_URL" > backup.dump`, and test a restore with `pg_restore`.

## Data sent to the AI provider
Analyzed files, and the text or records you use in Copilot, Email Studio and Excel Assistant, are sent to the Anthropic API and billed to your key. Check buyer confidentiality terms first.
