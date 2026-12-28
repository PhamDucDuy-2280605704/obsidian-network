# Email HTML escaping - OBSIDIAN NETWORK

Workspace Invitation and Account Deletion email templates share `escapeEmailHtml` from `src/lib/email/html.ts`.

The helper encodes all five HTML-significant characters (`&`, `<`, `>`, double quote, and apostrophe) before values are inserted into HTML text or quoted attributes. This protects user-controlled Workspace names, inviter labels, and generated invitation/confirmation URLs from being interpreted as markup.

HTML escaping is context handling, not URL validation. Account Deletion URLs continue to be validated by `buildAccountDeletionConfirmationUrl` before any confirmation-row upsert or token claim. Workspace Invitation URLs continue to be constructed from the server-validated `WORKSPACE_APP_URL` in the invitation action.

Regression tests exercise the helper and assert that both server-only mailers use it. They do not send email or access SMTP, Supabase Hosted, Auth, or application data.
