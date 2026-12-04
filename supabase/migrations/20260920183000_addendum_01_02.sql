-- Addendum 01 & 02: Organizer subscriptions, requests, webhook idempotency & quota RLS
DO $$ BEGIN
  CREATE TYPE public.organizer_request_status AS ENUM ('pending', 'quoted', 'approved', 'rejected');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS event_cap integer DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS events_used integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS subscription_expires_at timestamptz DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS subscription_status public.subscription_status NOT NULL DEFAULT 'active',
  ADD COLUMN IF NOT EXISTS created_by uuid REFERENCES public.users(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS public.organizer_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  request_type text NOT NULL DEFAULT 'new_access'
    CHECK (request_type IN ('new_access', 'renewal')),
  full_name text NOT NULL,
  email text NOT NULL,
  phone text NOT NULL,
  company_name text NULL,
  estimated_events integer NOT NULL DEFAULT 1,
  status public.organizer_request_status NOT NULL DEFAULT 'pending',
  quote_amount numeric NULL,
  payment_link_id text NULL,
  payment_link_url text NULL,
  notes text NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_organizer_requests_status
  ON public.organizer_requests(status);
CREATE INDEX IF NOT EXISTS idx_organizer_requests_payment_link_id
  ON public.organizer_requests(payment_link_id);

DROP TRIGGER IF EXISTS trg_organizer_requests_updated_at ON public.organizer_requests;
CREATE TRIGGER trg_organizer_requests_updated_at
  BEFORE UPDATE ON public.organizer_requests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.razorpay_webhook_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_key text NOT NULL UNIQUE,
  event_type text NOT NULL,
  payment_id text NULL,
  payment_link_id text NULL,
  organizer_request_id uuid REFERENCES public.organizer_requests(id) ON DELETE SET NULL,
  payload jsonb NOT NULL,
  processed_at timestamptz NOT NULL DEFAULT now()
);

-- Guard against privilege or quota escalation from client SDK
CREATE OR REPLACE FUNCTION public.prevent_user_privilege_escalation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR public.is_super_admin() THEN
    RETURN NEW;
  END IF;

  IF NEW.role IS DISTINCT FROM OLD.role
     OR NEW.event_cap IS DISTINCT FROM OLD.event_cap
     OR NEW.events_used IS DISTINCT FROM OLD.events_used
     OR NEW.subscription_expires_at IS DISTINCT FROM OLD.subscription_expires_at
     OR NEW.subscription_status IS DISTINCT FROM OLD.subscription_status THEN
    RAISE EXCEPTION 'Unauthorized modification of protected account or subscription fields';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_user_privilege_escalation ON public.users;
CREATE TRIGGER trg_prevent_user_privilege_escalation
  BEFORE UPDATE ON public.users
  FOR EACH ROW EXECUTE FUNCTION public.prevent_user_privilege_escalation();

-- Quota-enforced events insert policy
DROP POLICY IF EXISTS "Events insert active organizer or super admin" ON public.events;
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

ALTER TABLE public.organizer_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.razorpay_webhook_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Organizer requests public insert" ON public.organizer_requests;
CREATE POLICY "Organizer requests public insert"
  ON public.organizer_requests FOR INSERT
  TO anon, authenticated
  WITH CHECK (true);

DROP POLICY IF EXISTS "Organizer requests select own or super admin" ON public.organizer_requests;
CREATE POLICY "Organizer requests select own or super admin"
  ON public.organizer_requests FOR SELECT
  TO authenticated
  USING (user_id = auth.uid() OR public.is_super_admin());

DROP POLICY IF EXISTS "Organizer requests update super admin" ON public.organizer_requests;
CREATE POLICY "Organizer requests update super admin"
  ON public.organizer_requests FOR UPDATE
  TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

DROP POLICY IF EXISTS "Webhook events super admin select" ON public.razorpay_webhook_events;
CREATE POLICY "Webhook events super admin select"
  ON public.razorpay_webhook_events FOR SELECT
  TO authenticated
  USING (public.is_super_admin());

