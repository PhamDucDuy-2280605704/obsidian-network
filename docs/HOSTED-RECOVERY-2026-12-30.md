> **Historical snapshot — 30/12/2026:** the Hosted migration counts and pending-migration statements below describe the project on that date only. A read-only recheck on 01/01/2027 confirms 17/17 source migrations applied on Hosted, through `20261231120000_projects_tasks_role_boundaries`. Use `docs/DATABASE-MIGRATIONS.md`, `docs/SECURITY.md` and `docs/QUALITY-AND-ACCEPTANCE.md` for the current checkpoint. Do not treat the pending-migration instructions in this historical note as current deployment instructions.

> **Historical document:** phần bên dưới ghi lại cách cấu hình/triển khai ngày 30/12/2026. Current Hosted checkpoint 01/01/2027: 18/18 source migrations applied, including `20261231234246_projects_tasks_and_account_deletion_fk_indexes`; 18/18 public tables have RLS; 49/49 public SECURITY DEFINER functions pin empty `search_path`; no unindexed-FK Advisor finding remains. See `docs/DATABASE-MIGRATIONS.md` and `docs/SECURITY.md` for the current state. Do not treat old pending-migration notes below as current.
# Hosted recovery and local development setup — 30/12/2026

## Purpose

This note records the read-only review of Supabase Hosted and the safe setup for running the local Next.js app against that Hosted project. It does not apply database migrations, change Auth settings, or deploy the app.

## Hosted project checkpoint

- Project ref: `bgmyndhwlkglqrvfunsx`
- API URL: `https://bgmyndhwlkglqrvfunsx.supabase.co`
- Region: `ap-southeast-2`
- PostgreSQL: `17.12.0.002`
- Status at read-only review: `ACTIVE_HEALTHY`
- Current Hosted migration history: 14 versions through `20261228064651_account_deletion_atomic_claim`.
- Current source archive: 16 migrations.

### Pending migrations

| Migration | Purpose | Hosted status |
|---|---|---|
| `20261230002850_fix_account_deletion_claim_output_column_ambiguity.sql` | Fix ambiguous output-column references in Account Deletion claim/retry RPCs | Not applied |
| `20261230100000_workspace_projects_tasks.sql` | Add Workspace Projects & Tasks tables, RLS, assignment cleanup, RPCs and archive behavior | Not applied |

Read-only catalog checks confirmed that `workspace_projects`, `workspace_tasks`, and `list_workspace_projects` are absent on Hosted. The two Account Deletion RPCs also still have their pre-fix definitions. The application therefore must not represent these two changes as live on Hosted.

## Local app connected to Hosted

The recovery installer writes only the local developer's `.env.local` file:

- `NEXT_PUBLIC_SUPABASE_URL=https://bgmyndhwlkglqrvfunsx.supabase.co`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...` (public publishable key)
- `SUPABASE_SECRET_KEY=sb_secret_...` (server-only secret; prompted securely and never printed)
- `WORKSPACE_APP_URL=http://localhost:3000` (local development callback origin)

The installer backs up the existing `.env.local`, validates the Hosted URL and public key, requests the secret key through a hidden PowerShell prompt, and never stores a key in source files, logs, ZIP payloads, or Git.

For local sign-up, email confirmation and password recovery to return to the local app, review Supabase Dashboard → Authentication → URL Configuration and add `http://localhost:3000/**` to the Redirect URLs allow-list. Keep the actual production Site URL unchanged. This setting must be made by an authorized project owner; the recovery installer does not modify Hosted Auth settings.

Use dedicated test accounts only. The RAR supplied for review included E2E credential files; those files are not included in the recovery package. Rotate credentials that appeared in the uploaded archive before using those accounts again. Rotate the SMTP app password included in the archive as well.

## Feature availability on Hosted

- Existing modules covered by the first 14 Hosted migrations can use the Hosted database subject to normal Auth, SMTP and runtime configuration.
- Workspace Projects & Tasks remains gated with a clear notice until `20261230100000_workspace_projects_tasks.sql` is approved and applied.
- Account Deletion confirmation/claim acceptance should remain out of Hosted testing until `20261230002850_fix_account_deletion_claim_output_column_ambiguity.sql` is reviewed and applied.
- Do not run local pgTAP fixture scripts, destructive E2E tests, or database resets against Hosted.

## Review evidence and remaining operational gates

The source archive's Node tests, TypeScript typecheck and ESLint passed in the isolated review environment. Five tests skipped because the review intentionally excluded secret/E2E environment files and no dedicated Hosted test accounts were loaded. The user's Windows validation log from 30/12/2026 also recorded 408/408 pgTAP PASS, TypeScript PASS, ESLint PASS, npm audit with zero vulnerabilities, Production build PASS and smoke PASS before the final source corrections in this recovery package. These are distinct evidence sets; the latter must be rerun after installing this package.

The Hosted API key audit confirmed the supplied publishable key is the active key for this project. The Supabase Advisor read-only check returned no critical findings. Warning findings include Leaked Password Protection disabled and 31 `authenticated`-callable `SECURITY DEFINER` functions; review each function's authorization logic rather than mass-revoking grants.

## No Hosted write performed

The review and recovery package did not:
- apply migrations or run `db push`;
- modify tables, functions, grants, RLS, policies or data;
- alter Auth URL configuration or leaked-password protection;
- create, change or delete Hosted users;
- commit, push or deploy the application.

The two pending migrations require separate review and explicit approval before any Hosted schema change.
