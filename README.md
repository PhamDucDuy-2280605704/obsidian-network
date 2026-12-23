# Obsidian Network - Auth Isolation E2E kit

This kit tests User Portal and Admin Portal authentication in one Chromium browser context.

## Files

- `scripts/auth-isolation-e2e.cjs`: browser E2E tests.
- `scripts/run-auth-isolation-e2e.ps1`: Windows PowerShell runner. It verifies Supabase Local, temporarily supplies the Local URL and publishable key to child processes, installs Playwright if missing, installs Chromium, creates a disposable Local Platform Admin account through the Auth Admin API and the service-role-only `platform_admins` table, then runs the suite.

## Install into the project

Extract the ZIP into the Obsidian Network project root, allowing the `scripts` folder to merge. It replaces only the two E2E script files.

Run from PowerShell in the project root:

```powershell
Set-ExecutionPolicy -Scope Process Bypass -Force
.\scripts\run-auth-isolation-e2e.ps1
```

The runner does not edit `.env.local`, does not run migrations or `db reset`, and refuses to run unless `supabase status` identifies a loopback Local API. It also does not create, update, or delete the seeded Admin account; it only signs in with the credentials entered interactively. It creates two temporary User accounts and one temporary Platform Admin. Cleanup removes the temporary Admin role first, then deletes all three Auth users. It never changes or depends on the seeded Admin password.

The runner adds Playwright as an exact dev dependency when it is not already installed. Commit the resulting `package.json` and `package-lock.json` changes if you want to keep the test dependency.

Close any running Next.js dev server before starting because the E2E runner owns port 3199 and Next.js dev mode normally uses a shared build directory.
