# OBSIDIAN NETWORK — Supabase Hosted read-only security review

**Checkpoint:** 28/12/2026  
**Project:** bgmyndhwlkglqrvfunsx  
**Region / PostgreSQL:** ap-southeast-2 / 17.12.0.002  
**Plan / status:** Free / ACTIVE_HEALTHY  
**Reviewed source baseline:** GitHub master 33bedeecab966847be2c81333d756ff1ad420415

All database inspection in this review used read-only queries and catalog/Advisor reads. No migration apply, DDL, DML, grant, RLS, Auth setting, invitation, notification or user-deletion operation was performed.

## 1. Migration history

Hosted records 14 versions. The latest is 20261228064651 / account_deletion_atomic_claim. The source filename in the handover branch is renamed to the same already-applied version; migration SQL is not re-applied.

## 2. Catalog snapshot

| Check | Result |
|---|---:|
| Public tables with RLS | 16/16 |
| Public SECURITY DEFINER functions | 40 |
| Public functions with search_path = empty | 40/40 |
| Effective EXECUTE for anon | 0 |
| Effective EXECUTE for authenticated | 31 |
| Effective EXECUTE for service_role | 8 |
| Authenticated-callable functions without an auth/tenant guard hint in read-only scan | 0 |

The guard-hint scan checked for identity and scope signals such as auth.uid(), private.require_platform_admin(), private.is_platform_admin(), private.current_workspace_role(), private.can_read_workspace(), and current_user_is_platform_admin(). A matching hint is structural evidence only; it is not a formal proof of authorization or a substitute for negative tests.

The two Admin read RPCs that do not directly reference auth.uid() call private.require_platform_admin(). That helper calls private.is_platform_admin(), which verifies the current Auth UID against public.platform_admins.

## 3. Advisor findings

| Finding | Count / state | Disposition |
|---|---:|---|
| Authenticated-callable public SECURITY DEFINER | 31 WARN | Review callers and each function's actor/resource checks; do not bulk-revoke |
| RLS enabled without policy | 6 INFO | Server-managed tables; no direct browser DML grants; do not add broad policies |
| Unused index | 6 INFO | Workload snapshot; do not drop without usage/query-plan evidence |
| Leaked Password Protection | Disabled / WARN | Supabase Free plan limitation; Pro+ feature |

The six no-policy tables are server-managed. Their current effective browser grants do not provide direct INSERT/UPDATE/DELETE. Preserve this architecture unless a deliberate table-specific access design is approved.

## 4. RPC caller remediation on the handover branch

The initial static inventory found one client-side RPC in User login and one dynamic RPC name in Admin archive/restore. The handover branch:

- Moves User Portal login role validation to the existing server-side POST /api/auth/login endpoint, returning safe error codes for unconfirmed email, invalid credentials and Admin-portal routing.
- Replaces the dynamic Admin archive/restore function name with two literal RPC calls.
- Adds a full-project regression assertion for zero client, dynamic, unmatched, or authenticated-callable RPCs without a source caller.

These code changes must pass branch CI before the static report is considered clean. Do not confuse an Advisor EXECUTE warning with a proven exploit, and do not weaken recipient or Owner/Platform Admin checks to silence a scanner.

## 5. Runtime, CSP and data boundaries

- Vercel Production was READY on the reviewed master commit; the queried 24-hour runtime-error window returned no errors.
- Web Analytics is disabled; field LCP/INP/CLS are not measured.
- CSP is Report-Only. Public-page browser events were zero in the user's limited acceptance run; full authenticated User/Admin plus Realtime/Storage review remains NOT RUN.
- Targeted System Notification isolation, invitation negative cases, destructive Account Deletion E2E, backup/restore and incident-response exercise remain NOT RUN.
- Supabase CLI logical dumps exclude managed auth and storage schemas and object binaries. An application-schema dump is not a complete Supabase platform backup.

No Hosted security setting, migration, grant, policy, or data row was changed during this review.
