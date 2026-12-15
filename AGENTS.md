<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Project root

This repository is at `C:\Users\itszvon\OneDrive\Desktop\Pinned folders\Projects\Nested`. That path is authoritative for this project in every chat; the session working directory may differ. Audit artifacts live in `security-audit-2026-11-12/` outside the repository.

## Shipping

Ship every change without asking. When a requested change is made and verified
(typecheck, tests, build), commit it on `master`, apply any new migration, and
deploy to production with `npx vercel --prod`. Report the live result, not just
the diff.

Apply migrations before the code that needs them:

```powershell
npx supabase db query --remote --yes -f supabase/migrations/<file>.sql
npx vercel --prod
```

Verification gate before deploying: `npx tsc --noEmit`, `npm test`, `npm run build`.
