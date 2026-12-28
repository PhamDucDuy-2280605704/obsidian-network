# OBSIDIAN NETWORK — Incident-response tabletop

**Status:** Prepared, not executed.  
**Target:** discussion-only exercise; do not change Production, revoke credentials, delete data, send user notices, or run recovery commands during the exercise.  
**Suggested duration:** 45–60 minutes.  
**Participants:** incident lead, application owner, Supabase/Vercel operator, communications owner, evidence recorder.

## Exercise rules

1. Use synthetic scenario details only. Never paste tokens, passwords, service-role keys, cookies, private URLs, or personal user data into the worksheet.
2. For every decision, name one accountable owner and record the evidence needed before a real action.
3. Separate containment from recovery. No one changes Production during this tabletop.
4. A tabletop does not prove that backup, restore, key rotation, or session revocation works. Those need separately approved technical drills.

## Scenario A — service-role credential suspected exposed

- **Trigger:** a server-only secret may have appeared in an artifact, log, or external system.
- **Immediate questions:** Which environment(s) held the secret? Which deployments and logs could have received it? Was it actually exposed or only referenced by a placeholder?
- **Containment decision:** who can rotate the Supabase secret, update Vercel Production/Preview variables, verify the new server runtime, and retire the old credential?
- **Evidence:** exposure window, affected systems, rotation time, deployment IDs, verification of no client bundle exposure, and audit trail.
- **Recovery:** redeploy only after a reviewed rotation and test; assess any database access logs in the exposure window.

## Scenario B — Platform Admin session compromised

- **Trigger:** suspicious Admin activity or a report that an Admin credential/session may be compromised.
- **Immediate questions:** Which Admin account/session? Which actions and target users/workspaces? Are action/access audit logs available and time-synchronized?
- **Containment decision:** who can disable the affected Admin account/registry entry, revoke sessions, reset credentials, and verify the attacker cannot re-enter?
- **Evidence:** event IDs, timestamps, affected resources, session invalidation proof, and review of actions taken.
- **Recovery:** restore least-privilege access only after identity verification and an Admin access review.

## Scenario C — accidental deletion or destructive data change

- **Trigger:** an unexpected Account Deletion, workspace data loss, or incorrect database change.
- **Immediate questions:** Was an Auth identity deleted, an application row deleted, or a Storage object removed? Is there a transaction/audit record? What is the recovery point available on the current plan?
- **Containment decision:** who can pause the affected workflow or deployment without making the data loss worse?
- **Evidence:** request IDs, migration/commit/deployment, timestamps and before/after counts; never record raw tokens or passwords.
- **Recovery:** confirm an independently available recovery point first. Do not assume a Free-plan CLI application dump includes Auth users or Storage objects. Restore only to a separate compatible recovery project, validate, then decide a controlled cutover.

## Scenario D — invitation or notification abuse

- **Trigger:** invitations sent to unexpected recipients, token replay reports, or a targeted notification visible to the wrong account.
- **Immediate questions:** Which Workspace, invite/notice ID, recipient scope, actor, and audit event? Was it a broadcast or a target-user notice?
- **Containment decision:** who can revoke the affected invitation or remove the exact test/abusive notice after confirming impact?
- **Evidence:** recipient scope, status transitions, token rotation timestamps, recipient-isolation results, and audit row IDs; no token values or unnecessary personal data.
- **Recovery:** confirm wrong-recipient sessions/memberships and communicate only to impacted recipients through an approved owner.

## Exercise record

| Scenario | Detection source | Decision owner | Containment decision | Recovery dependency | Follow-up owner / due date |
|---|---|---|---|---|---|
| A — service-role exposure | NOT RECORDED | NOT ASSIGNED | NOT DECIDED | Secret rotation + deployment verification | NOT ASSIGNED |
| B — Admin session compromise | NOT RECORDED | NOT ASSIGNED | NOT DECIDED | Auth/session revocation evidence | NOT ASSIGNED |
| C — accidental deletion | NOT RECORDED | NOT ASSIGNED | NOT DECIDED | Separate verified restore point | NOT ASSIGNED |
| D — invitation/notification abuse | NOT RECORDED | NOT ASSIGNED | NOT DECIDED | Recipient and audit evidence | NOT ASSIGNED |

## Exit criteria

The exercise can be marked complete only after participants fill every row, agree who is authorized to perform each containment/recovery action, and document at least one improvement with an owner and due date. No such exercise was performed by generating this document.
