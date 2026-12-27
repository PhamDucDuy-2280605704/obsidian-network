-- OBSIDIAN NETWORK: system notification read markers are server-managed.
--
-- Clients must use mark_my_system_notification_read(uuid), which checks that
-- the notification is broadcast or targeted to auth.uid() before writing.
-- Direct table DML is unnecessary and would let a user create a read marker
-- for an arbitrary notification UUID, bypassing that recipient check.

REVOKE INSERT, UPDATE ON TABLE public.system_notification_reads
  FROM PUBLIC, anon, authenticated;

DROP POLICY IF EXISTS system_notification_reads_insert_own
  ON public.system_notification_reads;
DROP POLICY IF EXISTS system_notification_reads_update_own
  ON public.system_notification_reads;

-- Keep SELECT scoped to the current user. The recipient-scoped SECURITY DEFINER
-- RPC remains the only browser-facing write path and continues to perform the
-- notification visibility check in its INSERT ... SELECT predicate.
