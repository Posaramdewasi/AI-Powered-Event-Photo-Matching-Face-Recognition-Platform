-- Create private face_profiles storage bucket and object policies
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
    AND auth.uid()::text = (storage.foldername(name))[1]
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
    AND auth.uid()::text = (storage.foldername(name))[1]
  );

