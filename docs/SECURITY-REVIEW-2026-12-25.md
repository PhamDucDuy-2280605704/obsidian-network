# OBSIDIAN NETWORK — Security and Governance Review

**Review date:** 25/12/2026  
**Project:** Supabase Hosted `bgmyndhwlkglqrvfunsx` / PostgreSQL 17.12  
**Scope:** Read-only project status, migration history, function ACL/search_path, RLS table ACL and Supabase Advisor issues. No database writes were performed.

## 1. Project and migration state

- Project status: `ACTIVE_HEALTHY`.
- Region: `ap-southeast-2`.
- All 12 migration versions currently in GitHub `master` source are recorded in Hosted history.
- Latest migration: `20261224124408_account_deletion_finalization`.

Migration history confirms recorded versions; it does not prove every runtime authorization branch or browser workflow.

## 2. SECURITY DEFINER function catalog

Read-only PostgreSQL catalog query:

| Measurement | Result |
|---|---:|
| Public SECURITY DEFINER functions | 36 |
| Empty `search_path` pinned | 36/36 |
| `anon` can EXECUTE | 0 |
| `PUBLIC` has EXECUTE | 0 |
| `authenticated` can EXECUTE | 31 |

The Supabase Advisor reports 31 authenticated-callable SECURITY DEFINER functions. Those functions are intentional application RPC entry points in the current architecture; each must retain caller identity/scope validation. Advisor warnings must be reviewed function-by-function, not fixed by bulk revocation.

### Server-only RPCs checked individually

| Function | anon | authenticated | service_role | PUBLIC |
|---|---:|---:|---:|---:|
| `admin_create_system_notification` | No | No | Yes | No |
| `admin_delete_system_notification` | No | No | Yes | No |
| `complete_account_deletion_request` | No | No | Yes | No |

All three pin empty `search_path`.

## 3. RLS-enabled tables without direct policies

Advisor returns six tables:

- `account_deletion_confirmations`
- `platform_admin_access_logs`
- `platform_admin_action_logs`
- `platform_admins`
- `system_settings`
- `workspace_invitations`

Read-only table ACL inspection confirms for all six:

- RLS enabled.
- Policy count 0.
- `anon`: no direct SELECT/INSERT/UPDATE/DELETE.
- `authenticated`: no direct SELECT/INSERT/UPDATE/DELETE.

These are server-managed/RPC-managed tables in the current design. Do not add broad RLS policies merely to silence the Advisor finding. Re-evaluate if direct client access is intentionally introduced in a future change.

## 4. Account deletion behavior

Source implements email-confirmed self-service deletion; no Admin review/approval queue is present:

1. Signed-in User Portal user submits their own request.
2. Server stores only SHA-256 token hash, applies 30-minute expiry and 2-minute resend cooldown.
3. GET `/confirm-deletion` renders an explicit form and performs no deletion.
4. POST confirmation consumes the one-time token and invokes Auth Admin deletion.
5. Workspace membership / Platform Admin invariants may prevent Auth deletion; request is not finalized.
6. After Auth deletion succeeds, the FK detaches the user and service-only `complete_account_deletion_request(uuid)` finalizes the retained request, clears token hash/expiry and is idempotent.
7. If Auth deletion succeeds but finalization is not confirmed, UI reports `ok-untracked` for reconciliation rather than claiming Auth deletion failed.

The Admin Portal does not implement review/approve/reject/fulfil screens. The word `fulfilled` is the post-Auth-deletion bookkeeping state of the self-service flow, not an Admin approval action.

## 5. Advisor snapshot and decisions

| Finding | Current count/status | Decision |
|---|---:|---|
| Leaked Password Protection disabled | 1 warning | Remains a documented setting limitation; verify plan eligibility/settings before action. No application workaround. |
| Authenticated SECURITY DEFINER executable | 31 | Review each function; no bulk REVOKE. |
| RLS enabled, no policy | 6 info | Check ACL/server-side path; do not add wide policies. |
| Unused indexes | 8 info | Observe workload; do not drop from one snapshot. |

The 8 unused-index notices include some new V4 supporting indexes and older indexes. A low-traffic period immediately after index creation is not sufficient evidence to drop them.

## 6. Workspace / portal permission controls reviewed in source

- Workspace database role constraint allows only `owner`, `member`, `viewer`.
- Unique partial index and deferred constraint trigger enforce exactly one Owner per Workspace.
- Owner-scoped mutation RPCs use Workspace identity/role checks.
- Invitation creation is limited to `member`/`viewer`, token hash format and seven-day expiry; acceptance checks verified matching email and one-time state.
- Platform Admin and User Portal use separate cookies/session clients; route guards reject cross-portal role misuse.
- Platform Admin read access to Workspace content does not grant ordinary Owner mutation RPC rights. Explicit Admin operations such as archive/restore are separate privileged actions and should retain their own audit.
- Personal notification inbox and preferences remain recipient-scoped.

This section is static source review, not dynamic testing of every role/session branch.

## 7. Evidence limits

- No Hosted migration apply, schema write, ACL change, Auth setting change or data write was performed in this review.
- No full pgTAP run was executed on 25/12.
- No authenticated browser E2E or real email journey was executed on 25/12.
- Earlier user-reported local QA results are documented separately in `docs/QA-REPORT-2026-12-25.md`; they were not rerun in this review.
- A static catalog check cannot replace full branch coverage, penetration testing or production operational checks.

## 8. Follow-up order

1. Run local Node suite and build after applying the 25/12 documentation/RBAC regression patch.
2. Implement/execute authenticated browser tests for User/Admin session separation, Owner/Member/Viewer, cross-Workspace access, invitation and notification recipient privacy.
3. Run SQL/pgTAP on an explicitly approved isolated PostgreSQL test target if one becomes available; do not require the user to start Docker.
4. Review each Advisor warning with function body, grant, caller and test evidence. No blanket permission changes.
5. Observe query workload before changing indexes.
6. Revisit Leaked Password Protection only after checking actual plan/settings eligibility.
