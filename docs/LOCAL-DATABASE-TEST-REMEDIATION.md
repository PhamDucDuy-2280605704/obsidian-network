# Local PostgreSQL test-suite remediation

This local-only remediation addresses issues exposed by the Docker/Supabase Local database suite:

- The account-deletion claim and stale-retry RPCs return a `user_id` output column, so their UPDATE statements must qualify the target table column. The additive migration `*_fix_account_deletion_claim_output_column_ambiguity.sql` applies that correction.
- Auth RLS test fixtures use their own UUID range instead of the seeded local Platform Admin and Workspace Owner identities.
- Notification and Workspace notification tests capture the seeded baseline and assert fixture deltas instead of assuming an empty database.
- The expired-invitation fixture uses a top-level data-modifying CTE accepted by PostgreSQL.

The local migrations `20261230100000_workspace_projects_tasks.sql` and `*_fix_account_deletion_claim_output_column_ambiguity.sql` are source changes pending review. **Do not apply them to Supabase Hosted as part of this test workflow.**

Không áp dụng lên Supabase Hosted. Các migration này chỉ được kiểm tra trên Supabase Local cho tới khi có phê duyệt triển khai riêng.

The test runner uses only the Supabase Local stack and never runs `supabase link`, `--remote`, `--linked`, or `--db-url`.