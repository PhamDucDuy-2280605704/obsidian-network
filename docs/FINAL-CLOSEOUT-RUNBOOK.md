> **Current closeout snapshot (30/12/2026):** the latest verified evidence is in [`docs/CLOSEOUT-2026-12-30.md`](./CLOSEOUT-2026-12-30.md). It supersedes older commit/deployment checkpoints in the historical sections below. Do not promote historical `NOT RUN`, `SKIP` or PASS evidence to the current HEAD without a matching rerun.

<!-- CLOSEOUT-BATCH-07-2026-12-30 -->
# OBSIDIAN NETWORK — Final Operational Closeout

**Checkpoint:** 28/12/2026  
**Repository:** `PhamDucDuy-2280605704/obsidian-network`  
**Verified commit:** `33bedeecab966847be2c81333d756ff1ad420415`  
**Production:** `https://obsidian-network-two.vercel.app`  
**Supabase project:** `bgmyndhwlkglqrvfunsx` (Free plan; PostgreSQL 17.12; `ACTIVE_HEALTHY`)

This runbook separates what is already verified from what genuinely requires disposable identities, inboxes, a second recovery target, or plan features. A `SKIP` or `NOT RUN` is not a pass. Do not run destructive tests against personal, Owner, Platform Admin, or other production accounts.

## 1. Verified platform baseline

- GitHub Actions Quality run `52241295461`: `SUCCESS` on the verified commit.
- Vercel Production deployment `dpl_3pTQdc1mp2P7toLZSWT36GLEf6p9`: `READY`, source commit `33bedeecab966847be2c81333d756ff1ad420415`.
- Vercel runtime error scan for the last 24 hours: no runtime errors found.
- Supabase Hosted migration history: 14 versions, latest `20261228064651 / account_deletion_atomic_claim`.
- Read-only catalog: 16/16 public tables have RLS; 40 public `SECURITY DEFINER` functions have empty `search_path`; 31 are executable by `authenticated`, none by `anon`, eight by `service_role`.
- The two Admin read RPCs not caught by a simple direct `auth.uid()` scan call `private.require_platform_admin()`. That helper checks the authenticated UID against `public.platform_admins`.
- Security Advisor still lists 31 authenticated-callable `SECURITY DEFINER` functions as warnings. Function-level authorization tests are still needed; do not bulk-revoke `EXECUTE`.
- Six RLS-enabled tables have no policies and are server-managed; read-only catalog shows no `anon`/`authenticated` direct DML grants. Six unused-index notices are workload snapshots; do not drop them based on one sample.

## 2. Account Deletion — destructive E2E

**Status: NOT RUN.** Requires one disposable, email-verified Auth test user, its dedicated inbox, and an explicit deletion test approval. The confirmation POST permanently deletes that Auth identity.

Safe test sequence:

1. Create a disposable User that has no workspace ownership, no Platform Admin role, and no important data.
2. Submit an Account Deletion request and verify the confirmation email reaches only the disposable inbox.
3. Verify GET of the confirmation link does not mutate state.
4. Verify invalid, expired, altered, and replayed tokens are rejected.
5. POST the valid one-time confirmation exactly once; verify the Auth identity is deleted and request status becomes `fulfilled`.
6. Repeat the same POST and verify the idempotent response does not affect another account.
7. Record the disposable user ID (not email/password/token) and timestamps in the evidence report.

Do not use the actual owner/admin account. Do not place a confirmation URL or token in logs or chat.

## 3. System Notifications — recipient isolation

**Status: NOT RUN.** Requires one Platform Admin test identity and two separate User test identities.

1. From the Admin UI, create one *targeted* notification for User A only. Do not select broadcast.
2. Verify User A sees it in the User Portal and can mark it read.
3. Verify User B cannot see it, including by opening the relevant notification route directly.
4. Verify a non-admin cannot create or delete system notifications.
5. Delete only the test notification from the Admin UI; confirm the corresponding read marker is removed and an audit event is recorded.
6. Verify an unrelated notification is unchanged.

Do not broadcast a test notification to the production user base.

## 4. Workspace Invitation negative cases

**Status: normal invitation was previously accepted by the user; negative cases remain NOT RUN.** Use a dedicated test Workspace and test inboxes only.

| Case | Expected result | Data-side assertion |
|---|---|---|
| Wrong signed-in email | Accept denied | Invitation stays pending; no membership added |
| Unverified email | Accept denied | No membership added |
| Expired token | Accept denied | No membership added |
| Revoked invitation | Accept denied | Revoked status remains |
| Replay after successful accept | Second accept denied/idempotent-safe | No duplicate membership or audit side effect |
| Resend / token rotation | Old token denied, newest token accepted once | Only current token hash is valid |
| SMTP/provider rejection | UI does not report sent | Delivery status remains failed/retryable |

Do not use real customer inboxes. Record only outcome, test case, and synthetic IDs.

## 5. Authenticated browser permission matrix

The repository includes `scripts/permission-matrix-e2e.mjs` and `E2E-PERMISSION-CONFIG.example`.

**Status: NOT RUN on commit `33bedeec` in this closeout.** The suite needs four distinct, email-verified test accounts (Owner, Member, Viewer, Platform Admin), two workspaces, and `.env.e2e.local`. It signs in to Supabase Hosted, so Auth sign-in metadata and temporary sessions are changed. Both opt-in flags must be set to `YES` only after using dedicated accounts.

1. Copy `E2E-PERMISSION-CONFIG.example` to `.env.e2e.local`.
2. Populate only dedicated test identities and Workspace IDs locally. Never send passwords in chat or commit the file.
3. Set `E2E_CONFIRM_DEDICATED_TEST_ACCOUNTS=YES` and `E2E_CONFIRM_HOSTED_AUTH_SIGNIN=YES` after reviewing this note.
4. Run `node scripts/run-permission-matrix-e2e.mjs` from the repository root. The wrapper starts the already-built Next.js production app on a free localhost port, supplies that local origin to the suite, and always stops the server afterwards. It does not start Supabase Local.
5. Keep the output, browser/OS, commit, and test Workspace IDs in the evidence record; do not include passwords, cookies, tokens, or email confirmation links.

The suite's documented scope is read-oriented. It does not perform Workspace mutations, send invitations, change notification preferences, or delete accounts.

## 6. CSP Report-Only on authenticated pages

**Status: NOT RUN across all authenticated screens.** CSP remains Report-Only; do not enforce it based on an empty sample.

With the four test identities above:

1. Open User Portal routes: `/overview`, `/workspaces`, `/notifications`, `/notifications/preferences`, `/profile`, `/account/deletion-request`.
2. Open Admin read-only routes: `/admin`, `/admin/users`, `/admin/workspaces`, `/admin/notifications`, `/admin/settings`, `/admin/logs`, `/admin/audit`, `/admin/access-log`, `/admin/profile`.
3. In browser DevTools, keep Console and Network open; capture CSP violation events and note directive + blocked origin only.
4. Exercise normal navigation, forms without submitting mutations, and lazy-loaded UI; separately note third-party Realtime/Storage resources if present.
5. Verify reports use the redacted `/api/security/csp-report` endpoint and remain Report-Only. Do not store full URLs containing query strings, user IDs, emails, or tokens in the report.
6. Triage every violation before any future enforcement decision; keep a rollback plan.

## 7. Leaked Password Protection

**Status: BLOCKED by current plan.** Supabase organization is on the **Free** plan. Supabase documents Leaked Password Protection as available on Pro plans and above; it cannot be enabled on this current plan.

After a deliberate plan upgrade, use Supabase Dashboard → Authentication → Sign In / Providers → Email → “Prevent use of leaked passwords”. Save, then re-run Security Advisor and verify the warning clears. Do not test with an existing user password or a real user's account.

While remaining on Free, configure the available minimum password length (at least 8; a higher value such as 12 is a product decision) and character requirements in the same Email provider settings. This is a manual dashboard action and was not changed by this bundle.

## 8. Backup / restore and incident response

**Status: automated logical export prepared; no backup has been created or restored by this closeout.** Supabase Free plan does not include automatic daily backups. The CLI-based fallback is a manual logical export.

Run this from the repository root after installing Supabase CLI v3, signing in to the correct Supabase account, and starting Docker Desktop:

```powershell
Set-ExecutionPolicy -Scope Process Bypass -Force
& '.\scripts\Backup-Supabase-Hosted-Database.ps1'
```

The script is pinned to project `bgmyndhwlkglqrvfunsx`, uses CLI v3 `--remote=<project-ref>`, and invokes Docker only for the CLI's `pg_dump` container. It does **not** start Supabase Local. It writes `roles.sql`, `schema.sql`, and `data.sql` into a restricted folder under `D:\Dowloads`, rejects output paths inside the Git repository, verifies that the files are non-empty, and records SHA-256 checksums. Incomplete exports are removed on failure.

**Scope limitation — read before treating this as a backup:** the Supabase CLI intentionally excludes managed schemas such as `auth` and `storage`. Therefore these three files do **not** preserve Auth users, Auth sessions/MFA secrets, Auth provider configuration, Storage metadata or Storage object binaries. The export is an application-schema/data logical dump, not a full Supabase platform backup. `data.sql` may contain private application data but does not include managed Auth user/session data. Store it securely and never upload it to GitHub, chat, or a public file host.

To call the overall project backed up, the missing managed-service data/configuration must have a separately approved, vendor-supported protection path. The current Free plan has no automatic daily database backups. Do not improvise a raw `pg_dump` of managed schemas or restore any dump over Production.

Restore drill requirements (not executed):
1. Provision a separate recovery Supabase project/target; do not restore over Production.
2. Confirm region, PostgreSQL major version, extensions, schemas and target default privileges.
3. Restore only the supported logical export to the recovery target, in a reviewed order; verify `anon`/`authenticated` grants and RLS before connecting an app.
4. Independently reconcile the managed Auth and Storage services using an approved Supabase-supported backup/restore path. The three CLI files above cannot do this step.
5. Run migrations/catalog checks and a read-only app smoke test against the recovery target.
6. Record recovery duration and data-loss window. Retain evidence and explicitly approve cleanup of the recovery project.

### Incident-response tabletop worksheet

**Prepared, not executed.** Use `docs/INCIDENT-RESPONSE-TABLETOP.md` to conduct a 45–60 minute tabletop without changing Production. Scenarios cover leaked service-role credentials, compromised Platform Admin session, accidental data deletion, and invitation/notification abuse. Record detection, containment, decision owner, recovery path, user communications and follow-up actions. A tabletop is not a live incident test or a restore drill.

## 9. LCP / INP / CLS

**Status: NOT MEASURED.** Vercel Web Analytics is currently disabled. No field data was collected/enabled by this closeout.

Separate the measurements:
- Lab run: use Chrome Lighthouse/DevTools Performance on representative pages and a fixed device/network profile. Capture LCP, CLS, TBT and screenshots; TBT is not INP.
- INP field data: needs real interactions sampled via field telemetry (for example Next.js `useReportWebVitals` with an approved collection endpoint or an analytics product). Do not claim INP from a static page-load test.
- Field thresholds to report should use the 75th percentile across real visits: LCP <= 2.5 s, INP <= 200 ms, CLS <= 0.1 are “good” Core Web Vitals thresholds; sample size/window must be stated.

Vercel Web Analytics was not enabled because it would start collecting visitor/page-view data and uses the team's plan quota. Decide privacy/retention and cost first. The Next.js Web Vitals hook can report metrics, but a destination and retention policy are still required.

## 10. One-run commands after test identities and approval exist

From `D:\Works\Projects\obsidian-network`:

```powershell
Set-ExecutionPolicy -Scope Process Bypass -Force
& '.\scripts\Run-Final-Closeout.ps1'
```

This runs local full validation and public Production HTTP/browser GET acceptance. If `.env.e2e.local` is configured with both explicit `YES` flags, it starts the local Next.js production build on an available localhost port and runs the authenticated permission matrix against Supabase Hosted; the wrapper cleans up the local server afterwards. It does not automatically send invitations, create System Notifications, or delete an Auth account; those destructive/mutating checks remain explicit manual cases above.

## 11. Final acceptance definition

The repository build/CI/Production deployment and migration catalog are currently verified. The product is **not fully operationally accepted** while sections 2–6 and 8–9 remain `NOT RUN`, and section 7 is blocked by the Free plan. Do not close those statuses without the matching test output/evidence.

## Official references

- Supabase password strength / leaked password plan availability: https://supabase.com/docs/guides/auth/password-security
- Supabase backup coverage and restore behavior: https://supabase.com/docs/guides/platform/backups
- Supabase Free-plan backup note: https://supabase.com/kb/faqs/platform/free-plan-backups
- Supabase CLI `db dump` remote target and exclusions: https://supabase.com/docs/reference/cli/introduction
- Next.js Web Vitals collection: https://nextjs.org/docs/app/guides/analytics
