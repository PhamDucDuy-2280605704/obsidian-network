# Local validation fixes

This patch resolves the two code issues reported during local validation:

1. `src/app/workspace/loading.tsx` now uses the existing private loading component instead of importing a non-existent `src/app/workspaces/loading.tsx`.
2. The Admin Users page delegates ban-expiry evaluation to `src/lib/admin/user-status.ts`, keeping `Date.now()` outside React component render code.

## Re-run validation in PowerShell

```powershell
npm run typecheck
npm run lint
npm run build
npm test
npm run test:smoke
```

`test:smoke` must run after a successful production build. Do not type `smoke test` by itself; it is an npm script, not a PowerShell command.

## npm audit

Run `npm audit` and inspect the affected package, installed version, patched version, and whether the dependency is direct or transitive before changing the lockfile. Do not use `npm audit fix --force` without reviewing the resulting dependency changes.
