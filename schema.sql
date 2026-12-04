-- ============================================================================
-- Selfound — Consolidated Production PostgreSQL Schema (Supabase + pgvector)
-- ============================================================================
-- Run this entire file in the Supabase SQL Editor for initial setup.
-- Also tracked incrementally in supabase/migrations/.
-- ============================================================================

-- 1. EXTENSIONS
-- ----------------------------------------------------------------------------
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS vector;

DO $$
BEGIN
  CREATE EXTENSION IF NOT EXISTS pg_cron;
EXCEPTION
  WHEN OTHERS THEN
    RAISE NOTICE 'pg_cron extension skipped (not enabled or insufficient privileges): %', SQLERRM;
END
$$;

-- 2. CUSTOM ENUMS
-- ----------------------------------------------------------------------------
DO $$ BEGIN
  CREATE TYPE public.user_role AS ENUM ('super_admin', 'organizer', 'user');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.subscription_status AS ENUM ('active', 'suspended');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.application_status AS ENUM ('pending', 'approved', 'rejected');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.event_status AS ENUM ('processing', 'active', 'failed', 'expired', 'deleted');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.organizer_request_status AS ENUM ('pending', 'quoted', 'approved', 'rejected');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE public.extension_request_status AS ENUM ('pending', 'approved', 'rejected');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- 3. TABLES
-- ----------------------------------------------------------------------------

-- 3.1 Users (extends auth.users 1:1)
CREATE TABLE IF NOT EXISTS public.users (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.user_role NOT NULL DEFAULT 'user',
  full_name text NOT NULL,
  phone text NOT NULL,
  email text NOT NULL,
  face_profile_embedding vector(512) NULL,
  face_profile_status text NOT NULL DEFAULT 'pending'
    CHECK (face_profile_status IN ('pending', 'processing', 'ready', 'failed')),
  face_profile_processed_at timestamptz NULL,
  face_photo_path text NULL,
  terms_accepted_at timestamptz NULL,
  created_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  event_cap integer DEFAULT NULL,
  events_used integer NOT NULL DEFAULT 0,
  subscription_expires_at timestamptz DEFAULT NULL,
  subscription_status public.subscription_status NOT NULL DEFAULT 'active',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_users_role ON public.users(role);
CREATE INDEX IF NOT EXISTS idx_users_email ON public.users(email);
CREATE INDEX IF NOT EXISTS idx_users_phone ON public.users(phone);

-- 3.2 Events
CREATE TABLE IF NOT EXISTS public.events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  created_against_organizer_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  name text NOT NULL,
  description text NULL,
  drive_folder_url text NOT NULL,
  drive_folder_id text NOT NULL,
  status public.event_status NOT NULL DEFAULT 'processing',
  photo_count integer NOT NULL DEFAULT 0,
  sync_error text NULL,
  expires_at timestamptz NOT NULL,
  extended_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  extended_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_events_owner_id ON public.events(owner_id);
CREATE INDEX IF NOT EXISTS idx_events_status_expires_at ON public.events(status, expires_at);
CREATE INDEX IF NOT EXISTS idx_events_drive_folder_id ON public.events(drive_folder_id);

-- 3.3 Event Photos
CREATE TABLE IF NOT EXISTS public.event_photos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  drive_file_id text NOT NULL,
  file_name text NULL,
  thumbnail_url text NULL,
  mime_type text NOT NULL DEFAULT 'image/jpeg',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_event_photos_event_drive_file
  ON public.event_photos(event_id, drive_file_id);

-- 3.4 Photo Face Embeddings
CREATE TABLE IF NOT EXISTS public.photo_face_embeddings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_photo_id uuid NOT NULL REFERENCES public.event_photos(id) ON DELETE CASCADE,
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  embedding vector(512) NOT NULL,
  bounding_box jsonb NULL,
  detection_score double precision NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_photo_face_embeddings_event_id
  ON public.photo_face_embeddings(event_id);
CREATE INDEX IF NOT EXISTS idx_photo_face_embeddings_photo_id
  ON public.photo_face_embeddings(event_photo_id);
CREATE INDEX IF NOT EXISTS idx_photo_face_embeddings_embedding_hnsw
  ON public.photo_face_embeddings USING hnsw (embedding vector_cosine_ops);

-- 3.5 Event Invites
CREATE TABLE IF NOT EXISTS public.event_invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  invite_code varchar(6) NOT NULL UNIQUE,
  created_by uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_event_invites_code
  ON public.event_invites(invite_code);
CREATE INDEX IF NOT EXISTS idx_event_invites_event_id
  ON public.event_invites(event_id);

-- 3.6 Event User Joins
CREATE TABLE IF NOT EXISTS public.event_user_joins (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  joined_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_event_user_joins_unique
  ON public.event_user_joins(event_id, user_id);
CREATE INDEX IF NOT EXISTS idx_event_user_joins_user_id
  ON public.event_user_joins(user_id);

-- 3.7 User Event Matches
CREATE TABLE IF NOT EXISTS public.user_event_matches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  event_photo_id uuid NOT NULL REFERENCES public.event_photos(id) ON DELETE CASCADE,
  similarity_score double precision NOT NULL,
  is_liked boolean NOT NULL DEFAULT false,
  matched_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_user_event_matches_unique
  ON public.user_event_matches(user_id, event_photo_id);
CREATE INDEX IF NOT EXISTS idx_user_event_matches_user_event
  ON public.user_event_matches(user_id, event_id);

-- 3.8 Organizer Requests (New Access & Top-Up Renewals)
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

-- 3.9 Event Extension Requests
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

-- 3.10 Admin Invites
CREATE TABLE IF NOT EXISTS public.admin_invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  role public.user_role NOT NULL DEFAULT 'organizer',
  token text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 3.11 Razorpay Webhook Idempotency Log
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

-- 4. FUNCTIONS & TRIGGERS
-- ----------------------------------------------------------------------------

-- 4.1 Automatic updated_at trigger
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_users_updated_at ON public.users;
CREATE TRIGGER trg_users_updated_at
  BEFORE UPDATE ON public.users
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_events_updated_at ON public.events;
CREATE TRIGGER trg_events_updated_at
  BEFORE UPDATE ON public.events
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_event_photos_updated_at ON public.event_photos;
CREATE TRIGGER trg_event_photos_updated_at
  BEFORE UPDATE ON public.event_photos
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_organizer_requests_updated_at ON public.organizer_requests;
CREATE TRIGGER trg_organizer_requests_updated_at
  BEFORE UPDATE ON public.organizer_requests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_event_extension_requests_updated_at ON public.event_extension_requests;
CREATE TRIGGER trg_event_extension_requests_updated_at
  BEFORE UPDATE ON public.event_extension_requests
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 4.2 Role & Ownership Helper Functions (SECURITY DEFINER avoids RLS recursion)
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

-- 4.3 Prevent regular users/organizers from self-escalating role or quotas via client SDK
CREATE OR REPLACE FUNCTION public.prevent_user_privilege_escalation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Allow service_role / postgres (auth.uid() IS NULL) and super_admins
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

-- 4.4 Sync auth.users -> public.users on signup
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.users (
    id,
    role,
    full_name,
    phone,
    email,
    face_profile_status
  )
  VALUES (
    NEW.id,
    COALESCE((NEW.raw_user_meta_data->>'role')::public.user_role, 'user'),
    COALESCE(NEW.raw_user_meta_data->>'full_name', ''),
    COALESCE(NEW.raw_user_meta_data->>'phone', NEW.phone, ''),
    COALESCE(NEW.email, ''),
    'pending'
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

-- 4.5 Vector Cosine Similarity Matching RPCs
CREATE OR REPLACE FUNCTION public.match_user_to_event_photos(
  p_user_id uuid,
  p_event_id uuid,
  p_threshold double precision DEFAULT 0.42
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_embedding vector(512);
  v_inserted integer := 0;
BEGIN
  SELECT face_profile_embedding
    INTO v_embedding
  FROM public.users
  WHERE id = p_user_id;

  IF v_embedding IS NULL THEN
    RETURN 0;
  END IF;

  WITH best_matches AS (
    SELECT
      pfe.event_photo_id,
      MAX(1 - (pfe.embedding <=> v_embedding)) AS max_similarity
    FROM public.photo_face_embeddings pfe
    WHERE pfe.event_id = p_event_id
      AND (1 - (pfe.embedding <=> v_embedding)) >= p_threshold
    GROUP BY pfe.event_photo_id
  )
  INSERT INTO public.user_event_matches (user_id, event_id, event_photo_id, similarity_score)
  SELECT
    p_user_id,
    p_event_id,
    bm.event_photo_id,
    bm.max_similarity
  FROM best_matches bm
  ON CONFLICT (user_id, event_photo_id)
  DO UPDATE SET
    similarity_score = GREATEST(public.user_event_matches.similarity_score, EXCLUDED.similarity_score);

  GET DIAGNOSTICS v_inserted = ROW_COUNT;
  RETURN v_inserted;
END;
$$;

CREATE OR REPLACE FUNCTION public.match_event_for_all_joined_users(
  p_event_id uuid,
  p_threshold double precision DEFAULT 0.42
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_join record;
  v_total integer := 0;
  v_count integer := 0;
BEGIN
  FOR v_join IN
    SELECT euj.user_id
    FROM public.event_user_joins euj
    JOIN public.users u ON u.id = euj.user_id
    WHERE euj.event_id = p_event_id
      AND u.face_profile_embedding IS NOT NULL
  LOOP
    SELECT public.match_user_to_event_photos(v_join.user_id, p_event_id, p_threshold)
      INTO v_count;
    v_total := v_total + COALESCE(v_count, 0);
  END LOOP;

  RETURN v_total;
END;
$$;

-- 4.6 Event Expiration Helper (+ optional pg_cron schedule)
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

-- 5. STORAGE BUCKET (face_profiles)
-- ----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'face_profiles',
  'face_profiles',
  false,
  10485760,
  ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE
SET public = EXCLUDED.public,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "Users can upload own face profile" ON storage.objects;
CREATE POLICY "Users can upload own face profile"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'face_profiles'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );

DROP POLICY IF EXISTS "Users can view own face profile" ON storage.objects;
CREATE POLICY "Users can view own face profile"
  ON storage.objects FOR SELECT
  TO authenticated
  USING (
    bucket_id = 'face_profiles'
    AND (auth.uid()::text = (storage.foldername(name))[1] OR public.is_super_admin())
  );

DROP POLICY IF EXISTS "Users can update own face profile" ON storage.objects;
CREATE POLICY "Users can update own face profile"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'face_profiles'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );

DROP POLICY IF EXISTS "Users can delete own face profile" ON storage.objects;
CREATE POLICY "Users can delete own face profile"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'face_profiles'
    AND (auth.uid()::text = (storage.foldername(name))[1] OR public.is_super_admin())
  );

-- 6. ROW LEVEL SECURITY (RLS) POLICIES
-- ----------------------------------------------------------------------------
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_photos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.photo_face_embeddings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_invites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_user_joins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_event_matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organizer_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_extension_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_invites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.razorpay_webhook_events ENABLE ROW LEVEL SECURITY;

-- 6.1 users policies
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

-- 6.2 events policies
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

-- 6.3 event_photos policies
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

-- 6.4 photo_face_embeddings policies (restricted to super admin; backend/worker uses service role)
DROP POLICY IF EXISTS "Embeddings select super admin only" ON public.photo_face_embeddings;
CREATE POLICY "Embeddings select super admin only"
  ON public.photo_face_embeddings FOR SELECT
  TO authenticated
  USING (public.is_super_admin());

-- 6.5 event_invites policies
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

-- 6.6 event_user_joins policies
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

-- 6.7 user_event_matches policies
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

-- 6.8 organizer_requests policies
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

-- 6.9 event_extension_requests policies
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

-- 6.10 admin_invites & razorpay_webhook_events policies
DROP POLICY IF EXISTS "Admin invites super admin all" ON public.admin_invites;
CREATE POLICY "Admin invites super admin all"
  ON public.admin_invites FOR ALL
  TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

DROP POLICY IF EXISTS "Webhook events super admin select" ON public.razorpay_webhook_events;
CREATE POLICY "Webhook events super admin select"
  ON public.razorpay_webhook_events FOR SELECT
  TO authenticated
  USING (public.is_super_admin());

