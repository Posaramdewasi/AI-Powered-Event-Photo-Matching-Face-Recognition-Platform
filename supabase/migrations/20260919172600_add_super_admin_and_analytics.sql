-- Super Admin helpers, expiration cron helper, and core RLS policies
CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.users
    WHERE id = auth.uid()
      AND role = 'super_admin'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_event_owner(p_event_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.events
    WHERE id = p_event_id
      AND owner_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.expire_elapsed_events()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_updated integer := 0;
BEGIN
  UPDATE public.events
  SET status = 'expired',
      updated_at = now()
  WHERE status = 'active'
    AND expires_at < now();

  GET DIAGNOSTICS v_updated = ROW_COUNT;
  RETURN v_updated;
END;
$$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.unschedule('expire-selfound-events')
    WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'expire-selfound-events');

    PERFORM cron.schedule(
      'expire-selfound-events',
      '0 * * * *',
      'SELECT public.expire_elapsed_events();'
    );
  END IF;
EXCEPTION
  WHEN OTHERS THEN
    RAISE NOTICE 'Skipping pg_cron job registration: %', SQLERRM;
END
$$;

-- Storage policy upgrade for super admin access
DROP POLICY IF EXISTS "Users can view own face profile" ON storage.objects;
CREATE POLICY "Users can view own face profile"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'face_profiles'
    AND (auth.uid()::text = (storage.foldername(name))[1] OR public.is_super_admin())
  );

DROP POLICY IF EXISTS "Users can delete own face profile" ON storage.objects;
CREATE POLICY "Users can delete own face profile"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'face_profiles'
    AND (auth.uid()::text = (storage.foldername(name))[1] OR public.is_super_admin())
  );

-- Core table RLS policies
DROP POLICY IF EXISTS "Users select own or super admin" ON public.users;
CREATE POLICY "Users select own or super admin"
  ON public.users FOR SELECT
  TO authenticated
  USING (id = auth.uid() OR public.is_super_admin());

DROP POLICY IF EXISTS "Users update own or super admin" ON public.users;
CREATE POLICY "Users update own or super admin"
  ON public.users FOR UPDATE
  TO authenticated
  USING (id = auth.uid() OR public.is_super_admin())
  WITH CHECK (id = auth.uid() OR public.is_super_admin());

DROP POLICY IF EXISTS "Events select owner, joined attendee, or super admin" ON public.events;
CREATE POLICY "Events select owner, joined attendee, or super admin"
  ON public.events FOR SELECT
  TO authenticated
  USING (
    owner_id = auth.uid()
    OR public.is_super_admin()
    OR EXISTS (
      SELECT 1 FROM public.event_user_joins euj
      WHERE euj.event_id = events.id
        AND euj.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Events update owner or super admin" ON public.events;
CREATE POLICY "Events update owner or super admin"
  ON public.events FOR UPDATE
  TO authenticated
  USING (owner_id = auth.uid() OR public.is_super_admin())
  WITH CHECK (owner_id = auth.uid() OR public.is_super_admin());

DROP POLICY IF EXISTS "Events delete owner or super admin" ON public.events;
CREATE POLICY "Events delete owner or super admin"
  ON public.events FOR DELETE
  TO authenticated
  USING (owner_id = auth.uid() OR public.is_super_admin());

DROP POLICY IF EXISTS "Event photos select matched user, owner, or super admin" ON public.event_photos;
CREATE POLICY "Event photos select matched user, owner, or super admin"
  ON public.event_photos FOR SELECT
  TO authenticated
  USING (
    public.is_super_admin()
    OR public.is_event_owner(event_id)
    OR EXISTS (
      SELECT 1 FROM public.user_event_matches uem
      WHERE uem.event_photo_id = event_photos.id
        AND uem.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Embeddings select super admin only" ON public.photo_face_embeddings;
CREATE POLICY "Embeddings select super admin only"
  ON public.photo_face_embeddings FOR SELECT
  TO authenticated
  USING (public.is_super_admin());

DROP POLICY IF EXISTS "Event invites select authenticated" ON public.event_invites;
CREATE POLICY "Event invites select authenticated"
  ON public.event_invites FOR SELECT
  TO authenticated
  USING (public.is_super_admin() OR public.is_event_owner(event_id));

DROP POLICY IF EXISTS "Event invites insert owner or super admin" ON public.event_invites;
CREATE POLICY "Event invites insert owner or super admin"
  ON public.event_invites FOR INSERT
  TO authenticated
  WITH CHECK (public.is_super_admin() OR public.is_event_owner(event_id));

DROP POLICY IF EXISTS "Event invites delete owner or super admin" ON public.event_invites;
CREATE POLICY "Event invites delete owner or super admin"
  ON public.event_invites FOR DELETE
  TO authenticated
  USING (public.is_super_admin() OR public.is_event_owner(event_id));

DROP POLICY IF EXISTS "Joins select self, event owner, or super admin" ON public.event_user_joins;
CREATE POLICY "Joins select self, event owner, or super admin"
  ON public.event_user_joins FOR SELECT
  TO authenticated
  USING (
    user_id = auth.uid()
    OR public.is_event_owner(event_id)
    OR public.is_super_admin()
  );

DROP POLICY IF EXISTS "Joins insert self" ON public.event_user_joins;
CREATE POLICY "Joins insert self"
  ON public.event_user_joins FOR INSERT
  TO authenticated
  WITH CHECK (user_id = auth.uid() OR public.is_super_admin());

DROP POLICY IF EXISTS "Matches select self, event owner, or super admin" ON public.user_event_matches;
CREATE POLICY "Matches select self, event owner, or super admin"
  ON public.user_event_matches FOR SELECT
  TO authenticated
  USING (
    user_id = auth.uid()
    OR public.is_event_owner(event_id)
    OR public.is_super_admin()
  );

DROP POLICY IF EXISTS "Matches update own like flag" ON public.user_event_matches;
CREATE POLICY "Matches update own like flag"
  ON public.user_event_matches FOR UPDATE
  TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "Admin invites super admin all" ON public.admin_invites;
CREATE POLICY "Admin invites super admin all"
  ON public.admin_invites FOR ALL
  TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

