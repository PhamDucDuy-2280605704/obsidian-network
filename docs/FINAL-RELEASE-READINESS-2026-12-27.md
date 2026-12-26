# OBSIDIAN NETWORK — Final Release Readiness Checkpoint

- **Checkpoint:** 27/12/2026 (Asia/Ho_Chi_Minh)
- **Repository:** `PhamDucDuy-2280605704/obsidian-network`
- **Branch:** `master`
- **Remote baseline inspected:** `fc1ce71776a7872aee4a7979c15691e9842abdba`
- **Local patch scope:** test source and release-readiness documentation only; no runtime source, package lock, Supabase Hosted data, Vercel settings or environment variables.

## 1. Current deployment evidence

| Gate | Result | Evidence |
|---|---|---|
| GitHub Actions Quality #15 | **PASS** | Run `51991307345`; all 10 steps completed successfully on commit `fc1ce71`. |
| Vercel Production | **READY** | Deployment `dpl_9XmspW5izh6ZSnFyzUzazx8nykRo`, built from `fc1ce71`. |
| Production aliases | **Attached** | `obsidian-network-two.vercel.app` and `obsidian-network-git-master-phamducduy.vercel.app`. |
| User local validation after recent QA patch | **USER-REPORTED PASS** | User reported `ALL VALIDATION STEPS PASSED`; this does not mean the unpushed local test changes have run in GitHub Actions yet. |

References:

- Commit: <https://github.com/PhamDucDuy-2280605704/obsidian-network/commit/fc1ce71776a7872aee4a7979c15691e9842abdba>
- Actions: <https://github.com/PhamDucDuy-2280605704/obsidian-network/actions/runs/51991307345>
- Vercel: <https://vercel.com/phamducduy/obsidian-network/9XmspW5izh6ZSnFyzUzazx8nykRo>
- Production: <https://obsidian-network-two.vercel.app>

## 2. Production acceptance already confirmed by the user

| Journey | Result | Evidence boundary |
|---|---|---|
| SMTP TLS connection and authentication | **USER-CONFIRMED PASS** | `vercel env run ... --verify` returned both TLS and authentication PASS. |
| Diagnostic email delivery | **USER-CONFIRMED PASS** | SMTP accepted the single test message and user showed it in Gmail Inbox. |
| Real Workspace invitation email | **USER-CONFIRMED PASS** | User showed the invitation email delivered to the invited mailbox. |
| Accept invitation | **USER-CONFIRMED PASS** | User showed the success page and membership list with two members and the invited account assigned `MEMBER`. |

This confirms the normal invitation path on Production. It does **not** confirm every negative/security path on Production (wrong email, unverified email, expired token, revoked token, replay, or resend-token rotation).

## 3. Included release-readiness improvements

This package completes the local QA handoff in one batch:

1. Extends `supabase/tests/workspace_invitations.test.sql` to execute the revoked-token and resend-token-rotation probes, including acceptance with the rotated token.
2. Extends `tests/workspace-notifications-acceptance.test.mjs` to guard those new cases.
3. Adds `tests/release-readiness-2026-12-27.test.mjs` as a cross-module coverage inventory for Workspace core, Invitation, System Notifications, Account Deletion, accessibility and CSP.
4. Adds this checkpoint so recent CI/Production/user-confirmed evidence is not confused with older 26/12 snapshots.

The installer is idempotent per file. It accepts the exact original Git baseline, or recognizes when all named Invitation security probes are already present. An already-patched file is left byte-for-byte unchanged, so any additional local edits in that file are preserved. A partial patch or unrelated unpatched baseline is refused before writing anything. The installer makes a backup, preserves CRLF/LF, runs focused tests and rolls back files it wrote if a focused test fails.

## 4. Six product modules — source and acceptance status

| Module | Source status | Production acceptance |
|---|---|---|
| Public Home / Design System | Implemented; CI build and smoke pass | Public home previously user-confirmed accessible without Vercel login |
| Account / Authentication | Implemented; source regressions exist | Registration/recovery journeys need separate inbox/browser acceptance where not already verified |
| Dashboard | Implemented; CI/source coverage exists | Core route smoke pass; full interaction acceptance not complete |
| Workspace Management | Implemented: create/update, Owner/Member/Viewer, transfer, archive/restore, invitation lifecycle | Normal invite/email/accept path user-confirmed PASS; negative invitation cases remain test-source/pgTAP coverage only |
| In-app Notifications | Implemented: inbox, read state, filtering/pagination and preferences | Full browser/recipient acceptance not complete |
| Platform Admin | Implemented: separate portal, users/Workspace operations, System Notifications and audit | System Notification mutation acceptance: NOT RUN |

Features intentionally outside the approved product scope (for example chat/DM, tasks/Kanban, calendar, file management, AI assistant and native mobile app) are not hidden release blockers; they are future product work requiring a separate scope decision.

## 5. Remaining gates — not safe to mark complete yet

| Gate | Status | Why it remains open |
|---|---|---|
| PostgreSQL/pgTAP integration tests | **NOT RUN** | Existing runners are opt-in for Supabase Local/Docker. Do not run against Hosted by default; test transactions still acquire locks and exercise privileged functions. `SKIP is not PASS`. |
| Wrong-email / unverified / expired / replay / revoked / resend-token Invitation cases | **SQL test source extended; database execution NOT RUN** | The normal Production invite/accept journey passed, but the negative cases have not been executed against an approved isolated PostgreSQL target. |
| System Notification create/delete and recipient isolation | **NOT RUN** | Requires explicit test admin/recipient accounts and creation/deletion of test notices. Do not broadcast to real users. |
| Account Deletion end-to-end | **NOT RUN** | Destructive Auth-user deletion. Requires a dedicated disposable account and explicit destructive approval. |
| Responsive and keyboard accessibility across all routes | **NOT RUN** | Static source checks exist; manual browser checks at mobile/tablet/desktop sizes and keyboard-only focus are still required. |
| CSP Report-Only browser review | **NOT RUN** | Policy is Report-Only; inspect DevTools and classify violations before considering enforcement. No centralized report receiver is claimed. |
| Backup/restore drill and incident-response exercise | **NOT RUN** | Requires a separate approved operational exercise and recovery target. |
| Production runtime-error review | **NOT VERIFIED in this checkpoint** | CI and deployment state do not substitute for an authorized observability review. |

## 6. Safety and deployment boundary

- No Supabase Hosted migration, SQL DDL/DML, RLS, grant, Auth setting, user or application-data change is included.
- No real invitation or diagnostic email is sent by this installer.
- No Vercel environment variable, domain, project setting, deployment or alias is changed.
- No account is deleted and no System Notification is created or broadcast.
- SQL fixtures must run only on an approved isolated PostgreSQL target. Their `ROLLBACK` clauses do not authorize running them on Production without approval.

## 7. One-time handoff sequence

1. Install this package into the existing local checkout; the installer patches exact original-baseline files, preserves files that already contain the complete Invitation security probes, and refuses partial/unknown states.
2. Run `& '.\scripts\RUN-VALIDATION.ps1'` once.
3. In GitHub Desktop, review the complete combined change list and commit all test/documentation changes together.
4. Push once; then verify GitHub Actions and Vercel are attached to the same commit.
5. Keep the remaining manual/isolated gates above visible instead of reporting them as done.

Suggested Vietnamese commit message: `Hoàn thiện bộ kiểm thử và checkpoint phát hành OBSIDIAN NETWORK`.
