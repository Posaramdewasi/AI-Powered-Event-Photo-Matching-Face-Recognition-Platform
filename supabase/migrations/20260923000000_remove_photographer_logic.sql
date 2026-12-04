-- Consolidate legacy photographer role into organizer & drop legacy table
DROP TABLE IF EXISTS public.photographer_applications CASCADE;

ALTER TABLE public.users
  DROP COLUMN IF EXISTS owning_organizer_id;

UPDATE public.users
SET role = 'organizer'
WHERE role::text = 'photographer';

UPDATE public.admin_invites
SET role = 'organizer'
WHERE role::text = 'photographer';

-- Recreate user_role enum without 'photographer'
DROP POLICY IF EXISTS "Events insert active organizer or super admin" ON public.events;

ALTER TABLE public.users ALTER COLUMN role DROP DEFAULT;
ALTER TABLE public.admin_invites ALTER COLUMN role DROP DEFAULT;

ALTER TABLE public.users ALTER COLUMN role TYPE text USING role::text;
ALTER TABLE public.admin_invites ALTER COLUMN role TYPE text USING role::text;

DROP TYPE IF EXISTS public.user_role;
CREATE TYPE public.user_role AS ENUM ('super_admin', 'organizer', 'user');

ALTER TABLE public.users
  ALTER COLUMN role TYPE public.user_role USING role::public.user_role,
  ALTER COLUMN role SET DEFAULT 'user';

ALTER TABLE public.admin_invites
  ALTER COLUMN role TYPE public.user_role USING role::public.user_role,
  ALTER COLUMN role SET DEFAULT 'organizer';

CREATE POLICY "Events insert active organizer or super admin"
  ON public.events FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_super_admin()
    OR (
      owner_id = auth.uid()
      AND EXISTS (
        SELECT 1 FROM public.users u
        WHERE u.id = auth.uid()
          AND u.role IN ('organizer', 'super_admin')
          AND u.subscription_status = 'active'
          AND (u.subscription_expires_at IS NULL OR u.subscription_expires_at > now())
          AND (u.event_cap IS NULL OR u.events_used < u.event_cap)
      )
    )
  );
