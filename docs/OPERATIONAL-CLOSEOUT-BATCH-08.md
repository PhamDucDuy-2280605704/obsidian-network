# OBSIDIAN NETWORK — Batch 08 operational closeout

**Baseline audited:** `7186960701203398e7fe7c59463e59029ba327ca` (`master`)  
**Run model:** local Windows closeout with remote Production checks and dedicated Hosted Auth E2E only when the existing explicit opt-in configuration is present.

## Changes in this batch

1. User Portal login keeps the existing browser password sign-in and email-unconfirmed feedback, but moves the Platform Admin role decision to the existing same-origin `/api/auth/me` server guard. A client-side `.rpc()` call to `current_user_is_platform_admin` is removed.
2. Admin Workspace archive/restore uses two literal RPC names, each behind the same Platform Admin guard, typed confirmation, request audit, and result audit. The dynamic RPC expression is removed.
3. Regression tests assert both changes and scan the complete source tree for zero Client Component and dynamic RPC callsites. The previous dynamic archive/restore expression accounted for the two authenticated-callable Admin RPC names with no statically matched caller; splitting it into two literal calls lets the source audit match both functions without changing grants.
4. The existing dedicated-account permission E2E records sanitized CSP Report-Only events on authenticated User/Admin pages. It records directive, disposition and blocked origin/type only; it does not collect request query strings or sample text.
5. A verify-only SMTP step checks TLS/authentication when the local SMTP variables exist. It never sends an email.
6. A public-page browser lab sample records LCP, CLS and Event Timing on Home/Login at three viewport widths. The interaction latency maximum is explicitly **not** represented as field INP.

## Supabase Hosted — live read-only snapshot (30/12/2026)

- The current Supabase Advisor reports **31** `authenticated_security_definer_function_executable` warnings, **6** RLS-enabled/no-policy informational findings, **6** unused-index informational findings, and **1** Leaked Password Protection disabled warning. Security, performance and health check categories reported complete.
- A read-only catalog query confirmed all 31 authenticated-callable public `SECURITY DEFINER` functions currently have an empty `search_path` and are not executable by `anon`. The 31 warnings describe `authenticated` EXECUTE grants; they do not individually prove an authorization bypass. Functions must retain the grants needed by the User/Admin RPC architecture and enforce role/recipient/Owner scope internally. Do not bulk-revoke EXECUTE.
- The six no-policy tables are server-managed; the previously reviewed privilege inventory found no direct browser-role INSERT/UPDATE/DELETE grants. Do not add broad RLS policies merely to silence the informational advisor finding.
- Unused-index findings are workload snapshots; do not drop indexes without query/workload evidence. Leaked Password Protection remains a dashboard/plan feature decision and was not changed.
- The two prior `callableWithoutSourceCaller` results were `admin_archive_workspace(uuid)` and `admin_restore_workspace(uuid)`, both hidden behind one dynamic archive/restore RPC expression. Batch 08 replaces that expression with two literal calls; it does not change their database grants.

## What this batch does not do

- It does not create/delete Auth users, submit account deletion, send invitations, revoke/resend invitations, broadcast or target system notifications, or mutate Workspace records.
- It does not execute pgTAP files against Supabase Hosted, run Supabase Local/PostgreSQL Local, use Docker, apply migrations, or make schema/data/settings changes.
- It does not create a backup or restore to a second project. The previously verified organization plan was Free; the existing repository backup script depends on Docker-based pg_dump and excludes managed Auth and Storage object binaries.
- It does not turn a browser lab sample into field Core Web Vitals. Field INP requires real-user data over a meaningful observation window.

## Required interpretation of final statuses

- `PASS`: the named automated assertion actually ran and passed.
- `MEASURED`: a metric was collected in the stated environment and sample size.
- `MEASURED (LAB ONLY)`: controlled synthetic browser sample, not field data.
- `SKIP`, `NOT RUN`, `PARTIAL`, `REVIEW REQUIRED`: not PASS and not a release sign-off.

The authoritative run-specific output is written to `D:\Dowloads\obsidian-closeout-batch-08-*\FINAL-CLOSEOUT-REPORT.md`, alongside the complete log and Vitals JSON.
