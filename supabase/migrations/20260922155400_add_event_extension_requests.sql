-- Event extension requests table & RLS
DO $$ BEGIN
  CREATE TYPE public.extension_request_status AS ENUM ('pending', 'approved', 'rejected');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS public.event_extension_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  requested_by uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  requested_days integer NOT NULL CHECK (requested_days > 0),
  reason text NULL,
  status public.extension_request_status NOT NULL DEFAULT 'pending',
  reviewed_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  reviewed_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_event_extension_requests_event_id
  ON public.event_extension_requests(event_id);
CREATE INDEX IF NOT EXISTS idx_event_extension_requests_status
  ON public.event_extension_requests(status);

DROP TRIGGER IF EXISTS trg_event_extension_requests_updated_at ON public.event_extension_requests;
CREATE TRIGGER trg_event_extension_requests_updated_at
  BEFORE UPDATE ON public.event_extension_requests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.event_extension_requests ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Extension requests insert event owner" ON public.event_extension_requests;
CREATE POLICY "Extension requests insert event owner"
  ON public.event_extension_requests FOR INSERT
  TO authenticated
  WITH CHECK (
    requested_by = auth.uid()
    AND public.is_event_owner(event_id)
  );

DROP POLICY IF EXISTS "Extension requests select owner or super admin" ON public.event_extension_requests;
CREATE POLICY "Extension requests select owner or super admin"
  ON public.event_extension_requests FOR SELECT
  TO authenticated
  USING (requested_by = auth.uid() OR public.is_super_admin());

DROP POLICY IF EXISTS "Extension requests update super admin" ON public.event_extension_requests;
CREATE POLICY "Extension requests update super admin"
  ON public.event_extension_requests FOR UPDATE
  TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

