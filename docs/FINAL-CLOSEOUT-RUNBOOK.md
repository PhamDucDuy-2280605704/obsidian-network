# OBSIDIAN NETWORK — Final Operational Closeout

**Checkpoint:** 28/12/2026  
**Repository baseline:** master at 33bedeecab966847be2c81333d756ff1ad420415  
**Production:** https://obsidian-network-two.vercel.app  
**Supabase:** bgmyndhwlkglqrvfunsx · Free · ACTIVE_HEALTHY · PostgreSQL 17.12 · ap-southeast-2

This runbook separates verified automated checks from operational gates. SKIP and NOT RUN are never counted as PASS. Do not perform destructive tests against personal, Owner, or Platform Admin identities.

## 1. Verified automated closeout

User-confirmed Windows run of FIX7:

- Full project validation: ALL VALIDATION STEPS PASSED.
- Node tests: 316 total / 313 PASS / 0 FAIL / 3 SKIP. The three SKIP tests require an isolated Supabase Local/PostgreSQL target; this project uses Supabase Hosted.
- TypeScript, ESLint, dependency audit (0 vulnerabilities), Production build and local Production smoke: PASS.
- Public Production HTTP GET/browser acceptance: PASS. CSP Report-Only browser events in this public-page run: 0; this is a limited sample, not a full CSP sign-off.
- Authenticated Permission E2E: 18 PASS / 0 FAIL, using dedicated Owner, Member, Viewer and Platform Admin identities. The temporary local Production server selected http://localhost:63156 and was stopped cleanly.
- Server Action / Route Handler source inventory: 33 / 9; scanner reported zero unclassified entrypoints under its current rules.
- Vercel Production deployment on the reviewed master commit was READY; read-only 24-hour runtime-error query returned no errors.

The Permission E2E is read-oriented. It does not send invitations, create/delete System Notifications, change Workspace roles, or delete accounts. Hosted Auth sign-ins do create temporary sessions for the dedicated test identities.

## 2. Migration and Hosted state

- Hosted migration history contains 14 versions, latest 20261228064651 / account_deletion_atomic_claim.
- Source migration path is aligned to the already-applied Hosted version; this is a filename/reference alignment only. No SQL was applied to Hosted.
- 16/16 public tables have RLS.
- 40/40 public SECURITY DEFINER functions have empty search_path; 31 are executable by authenticated, 0 by anon, and 8 by service_role.
- The 31 Advisor warnings describe authenticated EXECUTE grants, not automatically vulnerabilities. Review function bodies and callers individually; never bulk-revoke.
- Six RLS-enabled tables without policies are server-managed; do not add broad policies. Six unused-index notices are workload snapshots; do not drop without workload/query-plan evidence.

## 3. Remaining operational gates

| Gate | Status | Safe completion requirement |
|---|---|---|
| Account Deletion destructive E2E | NOT RUN | Disposable verified Auth identity, dedicated inbox, explicit approval; valid POST permanently deletes that test identity |
| System Notification recipient isolation | NOT RUN | One Platform Admin test identity + two User test identities; send targeted only; no broadcast |
| Invitation negative cases | NOT RUN | Isolated test Workspace and inboxes for wrong-email, unverified, expired, revoked, replay and resend rotation |
| Full authenticated CSP review | NOT RUN | Review User/Admin routes plus Realtime/Storage in browser DevTools before any enforcement |
| Backup/restore drill | NOT RUN | Restore to a separate recovery target; never overwrite Production |
| Incident-response exercise | PREPARED, NOT EXECUTED | Agree on incident owner, recovery target, contact path and exercise window |
| Field Web Vitals | NOT MEASURED | Approved collection destination and privacy/retention decision; collect LCP/INP/CLS at the 75th percentile |

## 4. Backup limitations

The optional CLI logical export script is included at scripts/Backup-Supabase-Hosted-Database.ps1. It requires Supabase CLI v3 sign-in and Docker Desktop for the CLI's pg_dump container; it does not start Supabase Local. It is not automatically run. After reviewing the scope limitation below, the owner may run it from the repository root with: Set-ExecutionPolicy -Scope Process Bypass -Force; then & '.\\scripts\\Backup-Supabase-Hosted-Database.ps1'.

Supabase CLI dumps exclude managed auth and storage schemas. They do not preserve Auth users/sessions/MFA/provider configuration, Storage metadata, or Storage object binaries. Treat roles.sql, schema.sql, and data.sql as a sensitive application-schema/data export, not a complete platform backup. Never commit or upload exports.

A genuine backup/restore sign-off requires a separately approved plan for managed Auth, Storage metadata and object binaries, plus a successful restore into a separate recovery target.

## 5. Security and performance decisions

- Leaked Password Protection is disabled and unavailable on the current Supabase Free plan. Do not claim this warning is remediated.
- Vercel Web Analytics remains disabled; field LCP/INP/CLS have not been collected. Do not turn on collection without privacy/retention and plan-quota approval.
- CSP remains Report-Only. An empty public-page sample does not authorize enforcing CSP.
- Keep the six no-policy server-managed tables closed to browser DML and preserve recipient-scoped notification access.
- Read docs/SECURITY.md and the generated RPC inventories before proposing any grant or policy change.

## 6. Evidence and exit criteria

Record date, commit, branch, target, browser/OS and outcome. Never record passwords, tokens, cookies, confirmation URLs, service-role keys or SMTP credentials. Mark PASS only with actual output for that test and target; keep the remaining gates above as NOT RUN, NOT MEASURED, or PREPARED until evidence exists.

This repository has passed automated closeout and authenticated permission-matrix checks. It is not fully operationally accepted while destructive business flows, full CSP review, backup/restore and field metrics remain open.
