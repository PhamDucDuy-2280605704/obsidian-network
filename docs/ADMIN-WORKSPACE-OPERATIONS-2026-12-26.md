# Admin Workspace Operations — 26/12/2026

This patch adds a typed confirmation step to Platform Admin archive and restore actions. It does not change the existing database schema or RPC contract.

## Confirmation codes

- Archive an active Workspace: enter `LUU_TRU`.
- Restore an archived Workspace: enter `KHOI_PHUC`.

The browser uses a required text input and an exact `pattern`, but the Server Action independently validates the same code before writing the request audit event or invoking PostgreSQL. A forged or missing confirmation therefore cannot trigger the mutation.

## What the operation does

- Archive uses `admin_archive_workspace`, locks the Workspace row, revokes pending invitations, records invitation-revoked audit events, archives the Workspace and records the Workspace audit event in the database transaction.
- Restore uses `admin_restore_workspace`, changes the Workspace back to active, clears its archive metadata and records the Workspace audit event.
- Invitations revoked by archive remain revoked after restore. Restore does not re-send or reopen invitations.
- The Server Action records the Admin request before calling the RPC, then records completion or failure. A failed request-audit write stops the operation.
- Admin list/detail, Workspace detail and overview paths are revalidated after success.

## Validation

The patch adds Node regression tests for the UI confirmation, server-side checks, audit ordering, cache revalidation and the existing database RPC safeguards. The normal local validation pipeline also runs typecheck, ESLint, dependency audit, production build and smoke test.

The PostgreSQL functions and migrations are unchanged. This patch does not apply migrations, execute SQL against Supabase Hosted, mutate real users or workspaces, stage/commit/push Git changes, or deploy Vercel.
