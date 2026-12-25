# Stability baseline — 2026-12-26

## Purpose

This change establishes repeatable source validation and dependency update visibility before additional product features are added.

## Baseline and intended dependency updates

- Expected source baseline: `master` at `7c3891ca88e9e99a60d58535c648e347346ef037`.
- Next.js: `16.4.6` → `16.5.3`.
- React and React DOM: `19.3.0` → `19.3.1`.
- `eslint-config-next`: `16.4.6` → `16.5.3`.
- ESLint remains `10.15.0`; current Next.js ESLint documentation supports ESLint 10, while noting that some transitive plugins may still emit peer-dependency warnings.

## Code compatibility adjustment

The public site header uses the Next.js `Link` component for both desktop and mobile home-page hash links. The destinations remain `/#overview`, `/#workspaces`, `/#principles`, and `/#workflow`; only the navigation primitive changes from raw anchors to `Link`.

## Automated quality checks

GitHub Actions runs on pushes and pull requests targeting `master`:

1. `npm ci`
2. `npm test`
3. `npm run typecheck`
4. `npm run lint`
5. `npm audit --audit-level=high`

Dependabot checks npm dependencies and GitHub Actions weekly.

## Validation boundaries

- This patch does not apply Supabase migrations, mutate Hosted data, change Auth/RLS/grants, or rotate secrets.
- It does not commit, push, merge, create releases, or deploy to Vercel.
- Existing local PostgreSQL tests remain opt-in and are not treated as executed by the standard Node test run.
- A successful local build and smoke test do not replace browser-based acceptance tests or a production deployment check.
