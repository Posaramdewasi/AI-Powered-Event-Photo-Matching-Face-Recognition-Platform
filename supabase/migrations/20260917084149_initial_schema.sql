-- Initial Selfound database schema
DO $$ BEGIN
  CREATE TYPE public.user_role AS ENUM ('super_admin', 'organizer', 'photographer', 'user');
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
  owning_organizer_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_users_role ON public.users(role);
CREATE INDEX IF NOT EXISTS idx_users_email ON public.users(email);
CREATE INDEX IF NOT EXISTS idx_users_phone ON public.users(phone);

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

CREATE TABLE IF NOT EXISTS public.event_invites (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  invite_code varchar(6) NOT NULL UNIQUE,
  created_by uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_event_invites_code ON public.event_invites(invite_code);
CREATE INDEX IF NOT EXISTS idx_event_invites_event_id ON public.event_invites(event_id);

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

-- Legacy table (removed in migration 20260923000000)
CREATE TABLE IF NOT EXISTS public.photographer_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  status public.application_status NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_users_updated_at
  BEFORE UPDATE ON public.users
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_events_updated_at
  BEFORE UPDATE ON public.events
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TRIGGER trg_event_photos_updated_at
  BEFORE UPDATE ON public.event_photos
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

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
  SELECT p_user_id, p_event_id, bm.event_photo_id, bm.max_similarity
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

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_photos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.photo_face_embeddings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_invites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_user_joins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_event_matches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.photographer_applications ENABLE ROW LEVEL SECURITY;

