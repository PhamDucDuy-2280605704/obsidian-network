# OBSIDIAN NETWORK — Incident response tabletop

**Status:** Prepared, not executed  
**Checkpoint:** 28/12/2026  
**Scope:** Planning worksheet only; this document does not change Production, Supabase, Vercel, email, user sessions or application data.

## Exercise objective

Validate that the project owner and responders can identify an incident, contain it safely, preserve evidence, restore service from a verified recovery point, and communicate without exposing credentials or personal data.

## Scenario prompts

1. **Credential exposure:** a service credential may have appeared in a log or local file. Identify scope, rotate only after explicit owner approval, inspect access logs and confirm the secret is absent from client bundles.
2. **Unauthorized Workspace access:** a user reports seeing another Workspace. Preserve request identifiers, identify the route/RPC and role, verify RLS and function guards read-only, and isolate the affected path without broad grant changes.
3. **Notification recipient leak:** a targeted notice appears to an unintended recipient. Stop further sends, preserve notification IDs and audit evidence, verify recipient filtering/read-marker policy, and do not broadcast a test.
4. **Account Deletion inconsistency:** an account deletion has an ambiguous provider result. Follow the atomic claim/recovery lease runbook; do not manually delete Auth users or modify request rows outside the approved path.
5. **Backup/restore need:** Production data may be corrupted. Confirm a known recovery point, managed Auth/Storage coverage, a separate restore target, and a rollback decision before any restoration.

## Evidence checklist

- Incident owner and decision-maker identified.
- UTC/local timestamps and affected service/routes recorded.
- Request IDs, redacted error codes and synthetic test identifiers preserved.
- No passwords, raw tokens, cookies, confirmation URLs, service-role keys, SMTP credentials or user PII included.
- Containment action and its approval recorded.
- Recovery point, RPO/RTO assumption and restore target identified.
- Restore verified in a separate target before considering Production recovery.
- Customer/stakeholder communications reviewed by the owner.

## Stop conditions

Stop and escalate if the scope includes real-user account deletion, broad notification delivery, Workspace membership changes, production database restoration, key rotation, Supabase ACL/RLS/Auth settings, or Vercel deployment. These require the owner's explicit approval and a documented rollback plan.

## Exercise outcome

Leave outcome as NOT RUN until an actual facilitated exercise has a date, participants, scenario, evidence, findings, owners and remediation decisions. A prepared worksheet is not a completed incident-response test.
