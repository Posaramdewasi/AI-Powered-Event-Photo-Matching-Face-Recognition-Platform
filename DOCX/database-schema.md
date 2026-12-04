# Selfound — Database Schema

Database: **PostgreSQL via Supabase.** All tables use `uuid` primary keys (generated via `gen_random_uuid()`) unless noted. All tables track `created_at` and `updated_at` timestamps. Vector embeddings are stored using the `pgvector` extension.

---

## 1. Extensions & Custom Types

### Extensions
- `vector`: Required for storing 512-dimensional facial embeddings and performing cosine distance queries (`<=>`).
- `pg_cron`: Optional/managed extension used for automated event expiration schedules.

### Enums
```sql
CREATE TYPE user_role AS ENUM ('super_admin', 'organizer', 'user');
CREATE TYPE subscription_status AS ENUM ('active', 'suspended');
CREATE TYPE application_status AS ENUM ('pending', 'approved', 'rejected');
CREATE TYPE event_status AS ENUM ('processing', 'active', 'expired', 'deleted');
CREATE TYPE organizer_request_status AS ENUM ('pending', 'quoted', 'approved', 'rejected');
CREATE TYPE extension_request_status AS ENUM ('pending', 'approved', 'rejected');
```

> **Schema Migration Note:** The legacy `photographer` value was removed from `user_role`, and the `photographer_applications` table was dropped. Organizers directly manage events.

---

## 2. Table Definitions

### 2.1 `users`
Extends `auth.users` with application profile data, face embeddings, and organizer subscription quotas. Linked 1:1 with `auth.users.id`.

| Column | Type | Constraints / Defaults | Description |
|---|---|---|---|
| `id` | `uuid` | `PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE` | Matches Supabase Auth user ID |
| `role` | `user_role` | `NOT NULL DEFAULT 'user'` | Role: `super_admin`, `organizer`, or `user` |
| `full_name` | `text` | `NOT NULL` | User's full display name |
| `phone` | `text` | `NOT NULL` | Contact phone number |
| `email` | `text` | `NOT NULL` | Contact email address |
| `face_profile_embedding` | `vector(512)` | `NULL` | InsightFace Buffalo_S 512d facial embedding |
| `face_profile_processed_at` | `timestamptz` | `NULL` | Timestamp when embedding was generated |
| `created_by` | `uuid` | `REFERENCES public.users(id) ON DELETE SET NULL` | Creator admin ID (if manually provisioned) |
| `event_cap` | `integer` | `DEFAULT NULL` | Maximum events allowed (Organizers only) |
| `events_used` | `integer` | `DEFAULT 0` | Events created against quota (Organizers only) |
| `subscription_expires_at` | `timestamptz` | `DEFAULT NULL` | Subscription expiration (Organizers only) |
| `subscription_status` | `subscription_status`| `DEFAULT 'active'` | `active` or `suspended` |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Row creation timestamp |
| `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Row update timestamp |

**Indexes:**
- `CREATE INDEX idx_users_role ON public.users(role);`
- `CREATE INDEX idx_users_email ON public.users(email);`
- `CREATE INDEX idx_users_phone ON public.users(phone);`

---

### 2.2 `events`
Stores event metadata, Google Drive folder links, and lifecycle expiration timestamps.

| Column | Type | Constraints / Defaults | Description |
|---|---|---|---|
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | Event ID |
| `owner_id` | `uuid` | `NOT NULL REFERENCES public.users(id) ON DELETE CASCADE` | Creator user ID |
| `created_against_organizer_id` | `uuid` | `REFERENCES public.users(id) ON DELETE SET NULL` | Organizer account billed for this event |
| `name` | `text` | `NOT NULL` | Event display name |
| `description` | `text` | `NULL` | Optional event details |
| `drive_folder_url` | `text` | `NOT NULL` | Full Google Drive folder link |
| `drive_folder_id` | `text` | `NOT NULL` | Extracted Google Drive folder ID |
| `status` | `event_status` | `NOT NULL DEFAULT 'processing'` | `processing`, `active`, `expired`, `deleted` |
| `expires_at` | `timestamptz` | `NOT NULL` | Event expiration date/time |
| `extended_by` | `uuid` | `REFERENCES public.users(id) ON DELETE SET NULL` | Super Admin ID who approved extension |
| `extended_at` | `timestamptz` | `NULL` | Timestamp of extension approval |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Creation timestamp |
| `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Update timestamp |

**Indexes:**
- `CREATE INDEX idx_events_owner_id ON public.events(owner_id);`
- `CREATE INDEX idx_events_status_expires_at ON public.events(status, expires_at);`
- `CREATE INDEX idx_events_drive_folder_id ON public.events(drive_folder_id);`

---

### 2.3 `event_photos`
Tracks individual photo files indexed from the linked Google Drive folder.

| Column | Type | Constraints / Defaults | Description |
|---|---|---|---|
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | Photo ID |
| `event_id` | `uuid` | `NOT NULL REFERENCES public.events(id) ON DELETE CASCADE` | Parent event ID |
| `drive_file_id` | `text` | `NOT NULL` | Google Drive file ID |
| `thumbnail_url` | `text` | `NULL` | Fast preview/thumbnail URL |
| `mime_type` | `text` | `DEFAULT 'image/jpeg'` | File MIME type |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Creation timestamp |
| `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Update timestamp |

**Indexes:**
- `CREATE UNIQUE INDEX idx_event_photos_event_drive_file ON public.event_photos(event_id, drive_file_id);`

---

### 2.4 `photo_face_embeddings`
Stores facial recognition embeddings extracted from faces detected within an event photo.

| Column | Type | Constraints / Defaults | Description |
|---|---|---|---|
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | Embedding ID |
| `event_photo_id` | `uuid` | `NOT NULL REFERENCES public.event_photos(id) ON DELETE CASCADE` | Associated photo ID |
| `event_id` | `uuid` | `NOT NULL REFERENCES public.events(id) ON DELETE CASCADE` | Associated event ID |
| `embedding` | `vector(512)` | `NOT NULL` | InsightFace 512d face vector |
| `bounding_box` | `jsonb` | `NULL` | Face coordinates `{ x, y, width, height }` |
| `detection_score` | `float` | `NULL` | Detector confidence score |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Creation timestamp |

**Indexes:**
- `CREATE INDEX idx_photo_face_embeddings_event_id ON public.photo_face_embeddings(event_id);`
- `CREATE INDEX idx_photo_face_embeddings_photo_id ON public.photo_face_embeddings(event_photo_id);`

---

### 2.5 `event_invites`
Stores 6-character access codes used by attendees to join events.

| Column | Type | Constraints / Defaults | Description |
|---|---|---|---|
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | Invite record ID |
| `event_id` | `uuid` | `NOT NULL REFERENCES public.events(id) ON DELETE CASCADE` | Target event ID |
| `invite_code` | `varchar(6)` | `NOT NULL UNIQUE` | Unique 6-character code (alphanumeric) |
| `created_by` | `uuid` | `NOT NULL REFERENCES public.users(id) ON DELETE CASCADE` | Creator user ID |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Creation timestamp |

**Indexes:**
- `CREATE UNIQUE INDEX idx_event_invites_code ON public.event_invites(invite_code);`
- `CREATE INDEX idx_event_invites_event_id ON public.event_invites(event_id);`

---

### 2.6 `event_user_joins`
Records which attendees have joined which events.

| Column | Type | Constraints / Defaults | Description |
|---|---|---|---|
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | Join record ID |
| `event_id` | `uuid` | `NOT NULL REFERENCES public.events(id) ON DELETE CASCADE` | Joined event ID |
| `user_id` | `uuid` | `NOT NULL REFERENCES public.users(id) ON DELETE CASCADE` | Attendee user ID |
| `joined_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Timestamp of joining |

**Indexes:**
- `CREATE UNIQUE INDEX idx_event_user_joins_unique ON public.event_user_joins(event_id, user_id);`

---

### 2.7 `user_event_matches`
Caches matched photos for an attendee within an event, along with like/favorite flags.

| Column | Type | Constraints / Defaults | Description |
|---|---|---|---|
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | Match record ID |
| `user_id` | `uuid` | `NOT NULL REFERENCES public.users(id) ON DELETE CASCADE` | Attendee user ID |
| `event_id` | `uuid` | `NOT NULL REFERENCES public.events(id) ON DELETE CASCADE` | Event ID |
| `event_photo_id` | `uuid` | `NOT NULL REFERENCES public.event_photos(id) ON DELETE CASCADE` | Matched photo ID |
| `similarity_score` | `float` | `NOT NULL` | Cosine similarity score |
| `is_liked` | `boolean` | `NOT NULL DEFAULT false` | Favorite/liked status flag |
| `matched_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Match timestamp |

**Indexes:**
- `CREATE UNIQUE INDEX idx_user_event_matches_unique ON public.user_event_matches(user_id, event_photo_id);`
- `CREATE INDEX idx_user_event_matches_user_event ON public.user_event_matches(user_id, event_id);`

---

### 2.8 `organizer_requests`
Stores public applications submitted by prospective organizers, quotes, and payment link tracking.

| Column | Type | Constraints / Defaults | Description |
|---|---|---|---|
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | Request ID |
| `full_name` | `text` | `NOT NULL` | Applicant name |
| `email` | `text` | `NOT NULL` | Applicant email |
| `phone` | `text` | `NOT NULL` | Applicant phone |
| `company_name` | `text` | `NULL` | Business/studio name |
| `estimated_events` | `integer` | `NOT NULL DEFAULT 1` | Estimated event volume |
| `status` | `organizer_request_status`| `NOT NULL DEFAULT 'pending'` | `pending`, `quoted`, `approved`, `rejected` |
| `quote_amount` | `numeric` | `NULL` | Quoted price |
| `payment_link_id` | `text` | `NULL` | Razorpay payment link identifier |
| `notes` | `text` | `NULL` | Admin review notes |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Submission timestamp |
| `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Update timestamp |

---

### 2.9 `event_extension_requests`
Stores requests submitted by organizers to extend an event's active window.

| Column | Type | Constraints / Defaults | Description |
|---|---|---|---|
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | Request ID |
| `event_id` | `uuid` | `NOT NULL REFERENCES public.events(id) ON DELETE CASCADE` | Target event ID |
| `requested_by` | `uuid` | `NOT NULL REFERENCES public.users(id) ON DELETE CASCADE` | Organizer user ID |
| `requested_days` | `integer` | `NOT NULL` | Number of days requested |
| `status` | `extension_request_status`| `NOT NULL DEFAULT 'pending'` | `pending`, `approved`, `rejected` |
| `reviewed_by` | `uuid` | `REFERENCES public.users(id) ON DELETE SET NULL` | Reviewing Super Admin ID |
| `reviewed_at` | `timestamptz` | `NULL` | Review timestamp |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Creation timestamp |
| `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Update timestamp |

**Indexes:**
- `CREATE INDEX idx_event_extension_requests_event_id ON public.event_extension_requests(event_id);`
- `CREATE INDEX idx_event_extension_requests_status ON public.event_extension_requests(status);`

---

### 2.10 `admin_invites`
Stores invitation tokens for directly onboarding administrative or organizer accounts.

| Column | Type | Constraints / Defaults | Description |
|---|---|---|---|
| `id` | `uuid` | `PRIMARY KEY DEFAULT gen_random_uuid()` | Invite token ID |
| `email` | `text` | `NOT NULL` | Target email address |
| `role` | `user_role` | `NOT NULL DEFAULT 'organizer'` | Designated role |
| `token` | `text` | `NOT NULL UNIQUE` | Secure invitation token |
| `expires_at` | `timestamptz` | `NOT NULL` | Token expiration timestamp |
| `created_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Creation timestamp |
