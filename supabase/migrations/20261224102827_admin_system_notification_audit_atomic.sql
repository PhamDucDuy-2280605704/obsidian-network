-- Atomically create/delete a system notification and write its Admin audit event.
-- RPC execution is restricted to the server-side service_role key.

CREATE OR REPLACE FUNCTION public.admin_create_system_notification(
  p_actor_admin_id uuid,
  p_title text,
  p_content text,
  p_target_user_id uuid
)
RETURNS uuid
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_notification_id uuid;
  v_title text := pg_catalog.btrim(p_title);
  v_content text := pg_catalog.btrim(p_content);
BEGIN
  IF p_actor_admin_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.platform_admins AS pa WHERE pa.user_id = p_actor_admin_id
  ) THEN
    RAISE EXCEPTION 'Platform Admin access required' USING ERRCODE = '42501';
  END IF;

  IF v_title IS NULL OR pg_catalog.char_length(v_title) NOT BETWEEN 1 AND 120
    OR v_content IS NULL OR pg_catalog.char_length(v_content) NOT BETWEEN 1 AND 1000 THEN
    RAISE EXCEPTION 'Invalid system notification content' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.system_notifications (
    title, content, target_user_id, is_system, created_by
  ) VALUES (
    v_title, v_content, p_target_user_id, true, p_actor_admin_id
  )
  RETURNING id INTO v_notification_id;

  INSERT INTO public.platform_admin_action_logs (
    actor_admin_id, action, target_user_id, detail
  ) VALUES (
    p_actor_admin_id,
    'system_notification_created',
    p_target_user_id,
    pg_catalog.jsonb_build_object(
      'notification_id', v_notification_id,
      'title', v_title,
      'recipient_scope', CASE WHEN p_target_user_id IS NULL THEN 'all' ELSE 'user' END
    )
  );

  RETURN v_notification_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_delete_system_notification(
  p_notification_id uuid,
  p_actor_admin_id uuid
)
RETURNS boolean
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_title text;
  v_target_user_id uuid;
BEGIN
  IF p_actor_admin_id IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.platform_admins AS pa WHERE pa.user_id = p_actor_admin_id
  ) THEN
    RAISE EXCEPTION 'Platform Admin access required' USING ERRCODE = '42501';
  END IF;

  DELETE FROM public.system_notifications
  WHERE id = p_notification_id
  RETURNING title, target_user_id INTO v_title, v_target_user_id;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  -- DELETE and this audit INSERT are one PostgreSQL transaction.
  -- If the audit insert fails, the notification deletion rolls back too.
  INSERT INTO public.platform_admin_action_logs (
    actor_admin_id, action, target_user_id, detail
  ) VALUES (
    p_actor_admin_id,
    'system_notification_deleted',
    v_target_user_id,
    pg_catalog.jsonb_build_object(
      'notification_id', p_notification_id,
      'title', v_title,
      'recipient_scope', CASE WHEN v_target_user_id IS NULL THEN 'all' ELSE 'user' END
    )
  );

  RETURN true;
END;
$function$;

-- Server-only RPCs: browser roles cannot execute either function.
REVOKE ALL ON FUNCTION public.admin_create_system_notification(uuid, text, text, uuid)
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.admin_delete_system_notification(uuid, uuid)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.admin_create_system_notification(uuid, text, text, uuid)
  TO service_role;
GRANT EXECUTE ON FUNCTION public.admin_delete_system_notification(uuid, uuid)
  TO service_role;
