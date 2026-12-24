# OBSIDIAN NETWORK — Security and Governance Review

**Review date:** 24/12/2026  
**Project:** Supabase Hosted `bgmyndhwlkglqrvfunsx` / PostgreSQL 17  
**Scope:** Read-only schema, function-privilege and Supabase Advisor inspection. No database writes were performed by this review.

## Confirmed findings

### SECURITY DEFINER functions

- Supabase Advisor reports 31 public `SECURITY DEFINER` functions executable by `authenticated`.
- Read-only catalog inspection confirmed that all 31 are not executable by `anon` and pin `search_path` to an empty string.
- Every one of the 31 has an actor/scope marker in its definition: `auth.uid()`, a private Platform Admin check, a private Workspace-role check, or a trusted server actor parameter. This is a static review signal, not a substitute for runtime tests of every branch.
- The server-only mutation RPCs `admin_create_system_notification`, `admin_delete_system_notification` and `record_workspace_invitation_delivery` are executable by `service_role`, not by `anon` or `authenticated`.
- Trigger/helper functions are not exposed as browser-callable RPCs.

**Decision:** Do not revoke `EXECUTE` from all 31 functions. The user-facing functions are intended RPC entry points and perform identity or Workspace-scope checks. Preserve explicit grants and cover the invariants with pgTAP tests.

### RLS tables without direct policies

Supabase Advisor identifies six RLS-enabled tables without direct policies:

- `account_deletion_confirmations`
- `platform_admin_access_logs`
- `platform_admin_action_logs`
- `platform_admins`
- `system_settings`
- `workspace_invitations`

Read-only ACL inspection confirmed that `anon` and `authenticated` have no direct SELECT/INSERT/UPDATE/DELETE privileges on these tables. Access is intended through server-only service-role operations or narrowly scoped database RPCs. `workspace_invitations` is handled through security-definer RPCs rather than direct table grants.

**Decision:** Keep these tables server-managed. Do not add broad RLS policies merely to silence the Advisor finding.

### Foreign-key indexes

- Supabase Performance Advisor reported 17 unindexed foreign keys.
- Read-only `pg_catalog` inspection confirmed that the 17 referenced FK columns have no valid, non-partial covering index with the FK columns as the leading key columns.
- The V4 migration `20261224120027_foreign_key_supporting_indexes.sql` creates exactly those 17 indexes. The user verified its SHA-256 as `8E5692EA42DB897B9A2E6C48D48662C4679215A30A63A5D3DEB03AC543A97269`.
- An additional FK `account_deletion_requests.user_id` was visible in the catalog query but was not one of the 17 Advisor findings. It is deliberately excluded from V4 pending a separate workload review.
- Three indexes were reported unused. They were left intact; a short observation window and query/workload review are needed before dropping any index.

**Database state:** V4 migration is present in Local source only and has not been applied to Supabase Hosted.

### Password leak protection

Supabase reports Leaked Password Protection disabled. The project owner reports using the Supabase Free plan; this feature is not available on that tier. Keep it as a documented plan limitation rather than introducing an application workaround that could create false confidence.

## Account deletion behavior — source of truth

The current source implements email-confirmed self-service deletion, not an Admin review/fulfil workflow:

1. The signed-in user creates their own deletion request.
2. The server stores only a SHA-256 token hash, enforces a 2-minute resend cooldown and a 30-minute token expiry, and sends the confirmation email.
3. Opening the link with GET does not delete anything. The user must submit the explicit confirmation form (POST).
4. The server validates the one-time token and calls Supabase Auth Admin `deleteUser`.
5. Foreign-key restrictions prevent deletion while the user remains a Workspace member or a Platform Admin. A failed deletion resets the confirmation state and reports failure.

The database status enum contains review-oriented values, but the current Admin UI does not implement a review/approve/fulfil queue. After Auth deletion, the request row is retained because `user_id` is `ON DELETE SET NULL`. V5 adds a narrowly scoped `service_role` RPC that verifies the Auth user is detached and the email token was consumed, sets the retained request to `fulfilled`, and clears the consumed token hash/expiry. The confirmation page calls this RPC only after Auth Admin deletion succeeds. If finalization fails after Auth deletion, the page makes at most two total attempts (one initial call and one safe retry; the RPC is idempotent); if both attempts fail, it reports that the account was deleted but request history needs reconciliation, not that deletion failed. This is a Local source change until the generated migration is applied. Product/security documentation does not describe an Admin review queue as implemented.

## Evidence and limits

- User-reported Local V4 result: 122 Node tests passed, 0 failed, 2 skipped; typecheck, lint, build and smoke checks passed.
- The two skipped tests require Supabase Local PostgreSQL integration to be enabled; they are not counted as database integration passes.
- The read-only Hosted review verifies current schema metadata and grants, not every possible runtime authorization branch.
- The V4 pgTAP regression suite is source-only until run against Supabase Local.
- No GitHub push or Vercel deployment is part of this review.

## V5 local remediation (not yet applied to Hosted)

- Adds `complete_account_deletion_request(uuid)`, a `SECURITY DEFINER` function with `search_path = ''`, revoked from `PUBLIC`, `anon`, `authenticated` and `service_role`, then granted only to `service_role`.
- The RPC only transitions a request in `requested` state after the Auth FK has set `user_id` to NULL and a consumed confirmation (`confirmed_at`) plus token hash are present; it also verifies that the token expiry is later than the consumed timestamp. It sets `fulfilled`, clears `token_hash` and `expires_at`, refuses `under_review`/`approved` requests and expired confirmations, returns false on premature calls, and returns true without side effects when a completed request is retried.
- Confirmation POST calls the RPC after `auth.admin.deleteUser` succeeds. A failed finalization is surfaced as `ok-untracked`; it does not undo or misreport the successful Auth deletion.
- The SQL migration is generated by the local installer via `supabase migration new`; no remote migration push is included. The new pgTAP suite has not yet run.

## Follow-up order

1. Run the new `supabase/tests/security_definer_access.test.sql` against Supabase Local after confirming the Local migration set is current.
2. Review Auth password minimum/complexity settings supported by the Free tier; do not claim leaked-password screening is enabled.
3. Complete authenticated E2E tests for Owner/Member/Viewer, invitations, archive/restore, notification inbox privacy and Admin-only RPC rejection.
4. Apply and test the V5 account-deletion finalization migration on Supabase Local; confirm `fulfilled`, one-time token cleanup and idempotent behavior.
5. Only then review/apply the V4 indexes migration to Hosted with a separate explicit approval.
