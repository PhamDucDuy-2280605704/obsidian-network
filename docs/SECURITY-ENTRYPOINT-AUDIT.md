# Security Entrypoint Audit

## Purpose

This source-only audit inventories Next.js Server Actions and Route Handlers under `src/app`. It is intended to make the authentication boundary easier to review after route or action changes.

## What it checks

- Server Action modules and inline Server Actions.
- Whether known User Portal and Platform Admin guard helpers appear in each action body.
- The explicit session-and-role guard used by the Admin sign-out action.
- The one-time, expiring token boundary used by account-deletion confirmation.
- Current API/auth Route Handler methods and their static classifications.
- A textual `no-store` marker in auth-related Route Handler source.

## What it does not prove

This audit is not a TypeScript AST or data-flow analyzer. It does not prove that a guard helper is correct, that every branch is protected, or that authorization is enforced by PostgreSQL. The `no-store` result is a source-text indicator, not an HTTP response test. It does not connect to Supabase Hosted, read runtime sessions, exercise account deletion, send email, or mutate data.

Classifications that cannot be recognized are listed for manual review. A recognized classification is not a security certification.

## Run

```powershell
node scripts/security-entrypoint-audit.mjs --output "D:\Dowloads\obsidian-network-security-entrypoint-audit.md"
node --test kiem-thu/security-entrypoint-audit.test.mjs
```

The full project validation also runs the new test module through `npm test` after installation.
