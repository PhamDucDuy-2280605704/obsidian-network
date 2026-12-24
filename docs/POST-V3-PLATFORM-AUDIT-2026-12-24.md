# OBSIDIAN NETWORK — Platform audit after Admin Scalability V3

**Audit date:** 2026-12-24  
**Repository baseline:** `master` at `b95557e9b6638241d3946c2d8432d0f31234a3c3`  
**V3 source commit:** `6f3434d06a4fafdf245cb6fa472a6c53b51a6486`  
**V3 scope:** Admin user pagination/search and system-notification recipient search.

## Verified application state

The user reported the following local test run after installing V3:

| Check | Result |
|---|---:|
| `npm test` | 119 passed, 0 failed, 2 skipped (121 total) |
| `npm run typecheck` | PASS |
| `npm run lint` | PASS |
| `npm run build` | PASS |
| `npm run test:smoke` | PASS |

The user also verified the local Admin user page after the profile permission migration: all three test accounts displayed their `profiles.display_name` values. The notification recipient picker returned results by email and allowed a direct recipient to be selected. No real notification was sent during that check.

These are user-reported local results, not an independent test run in this audit.

## Verified Supabase Hosted state

Read-only checks against project `bgmyndhwlkglqrvfunsx` confirmed:

- Migration `20261224114431_admin_profiles_service_role_read` is recorded in remote migration history.
- `service_role` has `SELECT` on `public.profiles`; `anon` does not.
- `public.profiles` has RLS enabled and the three current rows have non-null `display_name` values.
- The profile permission migration did not change profile data or RLS policies.

V3 has not been included in a Vercel deployment in this release cycle. Deployment remains intentionally deferred.

## Security Advisor review

The 2026-12-24 Supabase Security Advisor snapshot reported:

- 31 `SECURITY DEFINER` functions executable by `authenticated`.
- Six tables with RLS enabled and no direct policies.
- Leaked-password protection disabled.

Read-only inspection of the live function catalog found `search_path = ''` on the inspected `SECURITY DEFINER` functions. Representative Admin RPC definitions call `private.require_platform_admin()` / `private.is_platform_admin()`; those helpers bind authorization to `auth.uid()` and the `platform_admins` table. Representative Workspace and notification RPCs use the caller identity and/or workspace-role checks. The two atomic system-notification RPCs and invitation-delivery recorder are granted to `service_role`, not `authenticated`. This was a focused review, not a line-by-line audit of every function body; keep a full RPC inventory review on the release checklist.

**Do not bulk-revoke `EXECUTE` from all 31 functions.** Most are required by the authenticated User Portal and have caller-specific checks. Review function-by-function if the application changes.

RLS-enabled/no-policy tables are not automatically a vulnerability. Some are intentionally accessed only through server-side service-role operations or guarded RPCs. Do not add broad policies merely to silence the Advisor; verify grants and access paths first.

Leaked-password protection is a Supabase Auth project setting, not an application migration. Check the current project's plan eligibility and the Authentication settings before treating this Advisor warning as actionable. On plans where the feature is unavailable, retain a strong minimum password length and character requirements. See the [Supabase password security guide](https://supabase.com/docs/guides/auth/password-security).

## Performance Advisor review

The 2026-12-24 snapshot reported 17 foreign-key columns without a leading-column index and three indexes not yet observed in use. The missing-index list was cross-checked against the live index catalog; each of the 17 listed columns lacked a covering leading-column index.

The affected tables are currently very small (reported relation sizes roughly 16–64 kB). Therefore this is a scale-readiness improvement, not evidence of an existing user-visible slowdown. V4 proposes one B-tree index for each affected foreign-key column. Indexes consume storage and add write overhead, so this set should be reviewed before applying; the immediate latency benefit may be small at current volume. The three indexes marked unused are intentionally retained; current data volume is too small to justify dropping them.

The proposed index set is limited to these 17 child-side columns: `platform_admin_access_logs(admin_user_id, workspace_id)`, `platform_admin_action_logs(actor_admin_id, target_user_id)`, `platform_admins(granted_by)`, `system_notification_reads(user_id)`, `system_notifications(created_by)`, `system_settings(updated_by)`, `workspace_audit_logs(actor_user_id, invitation_id, target_user_id)`, `workspace_invitations(accepted_by, created_by, revoked_by)`, `workspace_notification_events(actor_user_id)`, and `workspaces(archived_by, created_by)`. Existing indexes whose leading columns already cover a foreign key are not duplicated.

No LCP, INP, CLS, query-latency or load-test measurements were collected in this audit. Do not interpret Advisor findings as measured performance regression.

## Account deletion behavior that documentation must describe

The current implementation sends a one-time email confirmation link. Opening the link with GET does not delete the account; a POST confirmation action consumes the token and then calls the Auth Admin delete API. Deletion can be blocked by database invariants, including an account's Platform Admin or Workspace relationships. This is different from an Admin review/fulfil workflow. Keep documentation aligned with the current implementation unless the product decision changes.

## Remaining release work

1. Apply the V4 index migration only after review and explicit approval; it is generated locally by Supabase CLI and is not pushed to Hosted by the installer.
2. Run the V4 pgTAP test where Supabase Local is available, then re-run Supabase Performance Advisor after the migration is applied.
3. Complete authenticated end-to-end tests for registration/email confirmation, password recovery, Workspace invitation delivery/acceptance, role changes, Owner transfer, notification read state, Admin lock/unlock, audit logging and deletion confirmation. Use dedicated test accounts and avoid destructive actions on real accounts.
4. Review Auth leaked-password protection against the current Supabase plan and enable it if available.
5. Defer CSP/HSTS and browser production checks until the next Vercel deployment window; do not claim they are verified yet.
6. Keep the Vercel deploy deferred until the user explicitly requests it.
