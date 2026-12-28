# OBSIDIAN NETWORK — Supabase Hosted read-only review

**Checkpoint:** 28/12/2026  
**Repository commit reviewed:** `33bedeecab966847be2c81333d756ff1ad420415`  
**Supabase project:** `bgmyndhwlkglqrvfunsx`  
**Region / Postgres:** `ap-southeast-2` / PostgreSQL `17.12.0.002`  
**Plan / status:** Free / `ACTIVE_HEALTHY`

This report records read-only checks performed against the Hosted project. No SQL writes, migration apply, grant changes, RLS changes, Auth configuration changes, notification sends, invitation sends, or user deletions were performed as part of this review.

## 1. Migration history

- Supabase Hosted records **14 migration versions**.
- The latest Hosted version is `20261228064651 / account_deletion_atomic_claim`.
- The GitHub source at the reviewed commit still names the migration file `20261227161500_account_deletion_atomic_claim.sql`; the closeout installer renames this source file to the already-applied Hosted version and updates both Account Deletion source-test references (the dedicated deletion suite and the security-entrypoint audit). It does **not** apply SQL to Hosted.
- After installer completion, `supabase/migrations/` should contain 14 files whose 14 timestamp versions match Hosted.

## 2. Security-definer inventory and ACL

Read-only PostgreSQL catalog checks returned:

| Check | Result |
|---|---:|
| Public `SECURITY DEFINER` functions | 40 |
| Functions with `search_path = ''` | 40/40 |
| Effectively executable by `anon` | 0 |
| Effectively executable by `authenticated` | 31 |
| Effectively executable by `service_role` | 8 |

The Supabase Security Advisor still reports the 31 authenticated-callable functions as warnings. That warning describes their effective EXECUTE privilege; it is not, by itself, proof that each function lacks an authorization check. The function bodies were sampled and cross-checked against their trust helpers:

- The two Admin read RPCs without a direct `auth.uid()` expression call `private.require_platform_admin()`. That helper calls `private.is_platform_admin()`, which checks `auth.uid()` against `public.platform_admins`.
- Workspace invitation create/resend/revoke functions check `auth.uid()`, require the current Workspace Owner, require an active Workspace, and lock the Workspace before the invitation row.
- Invitation acceptance checks a signed-in actor, verified email, token hash format, active Workspace, pending/unexpired token, email equality, and absence of an existing membership before inserting the membership and audit row in one transaction.
- System-notification listing only returns broadcast notices or notices targeted to `auth.uid()`. Mark-as-read only inserts a marker for a notice visible to that same user.
- Admin notification create/delete RPCs are callable only by `service_role`; the Server Action checks the Admin session and Platform Admin role before invoking them. Create/delete and their audit writes share a database transaction.
- Account-deletion claim/retry/renew/release/finalize RPCs are restricted to `service_role`; the migration uses an empty `search_path` and an atomic claim/recovery lease.

These are source/catalog reviews, not a substitute for negative authorization E2E with dedicated test identities. **Do not bulk-revoke EXECUTE** from the 31 functions: several are legitimate authenticated RPCs with in-function authorization checks.

## 3. RLS, table grants and recipient isolation

- All **16/16** public tables have RLS enabled.
- Six RLS-enabled tables have no policies and are server-managed. Their current role grants do not give `anon` or `authenticated` direct table DML. Do not create generic policies merely to silence the informational Advisor warning.
- `system_notifications` grants authenticated users SELECT with a policy limited to broadcast or `target_user_id = auth.uid()`.
- `system_notification_reads` grants authenticated users SELECT only, with a policy limited to `user_id = auth.uid()`. Browser INSERT/UPDATE/DELETE are revoked; the recipient-scoped RPC is the write path.
- `workspace_invitations` has RLS enabled, no browser role grants, and no direct browser policy. Read/write runs through trusted server/RPC paths.
- `account_deletion_requests` exposes only a user's own request rows. The insertion policy fixes `user_id = auth.uid()` and `status = 'requested'`; subsequent privileged state transitions use the service-role path.
- Personal `notifications` is SELECT-scoped to `recipient_user_id = auth.uid()`. Notification preferences are scoped to the current user.

Current data snapshot (counts only; no emails, tokens, or user IDs): one Account Deletion request is `fulfilled`; Workspace Invitations include three `accepted` and one `revoked`. No request was found in the `deleting` state at the time of the query. This is only a point-in-time snapshot.

## 4. Advisor findings and plan limitations

| Finding | Current status | Safe disposition |
|---|---|---|
| 31 authenticated-callable `SECURITY DEFINER` functions | WARN | Review each function/caller and run negative authorization tests; do not bulk-revoke. |
| 6 RLS-enabled tables without policies | INFO | Server-managed; preserve no-browser-grant design. |
| 6 unused-index notices | INFO | Workload snapshot only; don't drop without query/workload evidence. |
| Leaked Password Protection disabled | WARN | Blocked by the current Free plan; Supabase documents this feature as Pro and above. |
| Health Advisor | No findings in the returned review | Continue monitoring. |

Vercel Production is `READY` on the reviewed commit, and the 24-hour Vercel runtime error query returned no runtime errors. Vercel Web Analytics is disabled; no field Web Vitals data was collected or enabled by this review.

## 5. E2E boundaries

The following still require dedicated identities/inboxes or a separate recovery target and were **not run** here:

- Account Deletion with a disposable, verified Auth user (the final POST permanently deletes that user).
- Targeted System Notification: User A sees it, User B cannot see it, then deletion/audit/read-marker cascade.
- Invitation wrong-email, unverified, expired, revoked, replay, resend-token rotation, and provider-rejection cases.
- Authenticated browser permission matrix for Owner, Member, Viewer, and Platform Admin.
- CSP violation review on authenticated User/Admin screens.
- Backup/restore drill, a managed Auth-user protection path, and a full Storage-object export. Supabase CLI `db dump` excludes managed `auth` and `storage` schemas; an application dump therefore does not preserve Auth users/sessions/MFA/provider configuration, Storage metadata, or Storage object binaries.
- Real-user field LCP/INP/CLS measurements.

Do not mark any of these PASS without the corresponding test output and evidence. The operational steps are in `docs/FINAL-CLOSEOUT-RUNBOOK.md`.

## 6. Reproduction

- Read-only SQL checks: `supabase/checks/final-closeout-read-only.sql`
- Source-only RPC/security audit reports: run `scripts/Run-Final-Closeout.ps1` after the project patch is installed.
- Full local validation: `scripts/RUN-VALIDATION.ps1`
- Public Production HTTP/browser GET-only acceptance: `npm run test:production`

This report is not a penetration test, formal compliance attestation, backup, or restore certification.
