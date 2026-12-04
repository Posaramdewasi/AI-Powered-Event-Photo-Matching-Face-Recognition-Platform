# Selfound — API Contracts

This document specifies the REST API endpoints exposed by the Node.js / Express backend (`backend/src/routes/`). 

---

## Standard Response Envelope

All API endpoints return JSON conforming to the standard envelope:

**Success (2xx):**
```json
{
  "success": true,
  "data": { ... }
}
```

**Error (4xx / 5xx):**
```json
{
  "success": false,
  "error": {
    "code": "STRING_ERROR_CODE",
    "message": "Human-readable explanation of error",
    "details": null
  }
}
```

---

## 1. Authentication & Face Profile (`/auth`)

### `POST /auth/signup`
Creates a new user account, stores profile information, and initiates face embedding extraction.
- **Content-Type:** `multipart/form-data`
- **Fields:**
  - `email` (string, required)
  - `phone` (string, required)
  - `password` (string, required)
  - `full_name` (string, required)
  - `terms_accepted` (boolean, required: must be `true`)
  - `face_photo` (file, required: reference selfie image)
- **Response (201):**
  ```json
  {
    "success": true,
    "data": {
      "user": { "id": "uuid", "email": "string", "role": "user" },
      "face_profile_status": "processing"
    }
  }
  ```

### `GET /auth/face-profile-status`
Polls the extraction status of the authenticated user's face profile.
- **Headers:** `Authorization: Bearer <token>`
- **Response (200):**
  ```json
  {
    "success": true,
    "data": {
      "status": "ready" | "processing" | "failed",
      "processed_at": "ISO-8601 string or null"
    }
  }
  ```

---

## 2. Events (`/events`)

### `POST /events`
Creates an event, validates organizer subscription quotas, and triggers background ML indexing.
- **Auth:** Organizer or Super Admin
- **Request Body:**
  ```json
  {
    "name": "Summer Gala 2026",
    "description": "Annual celebration",
    "drive_folder_url": "https://drive.google.com/drive/folders/1ABC...",
    "expires_in_hours": 72
  }
  ```
- **Quota Validation:** Fails with `403 SUBSCRIPTION_LIMIT_REACHED` if `events_used >= event_cap`, or `403 SUBSCRIPTION_EXPIRED` if `subscription_expires_at < now()`.
- **Response (201):**
  ```json
  {
    "success": true,
    "data": {
      "id": "uuid",
      "name": "Summer Gala 2026",
      "status": "processing",
      "drive_folder_id": "1ABC...",
      "expires_at": "2026-09-28T12:00:00Z"
    }
  }
  ```

### `GET /events`
Returns all events owned by the calling Organizer, or all events platform-wide if called by Super Admin.
- **Auth:** Organizer or Super Admin
- **Response (200):**
  ```json
  {
    "success": true,
    "data": [
      {
        "id": "uuid",
        "name": "Summer Gala 2026",
        "status": "active",
        "expires_at": "ISO-8601",
        "photo_count": 450,
        "attendee_count": 82
      }
    ]
  }
  ```

### `GET /events/joined`
Returns all events that the authenticated attendee has joined.
- **Auth:** Attendee (User)
- **Response (200):**
  ```json
  {
    "success": true,
    "data": [
      {
        "id": "uuid",
        "name": "Summer Gala 2026",
        "joined_at": "ISO-8601",
        "matched_photos_count": 18
      }
    ]
  }
  ```

### `GET /events/:id`
Retrieves single event details.
- **Response (200):** `{ "success": true, "data": { "id": "uuid", ... } }`

### `POST /events/:id/retry`
Retries background processing for an event in `failed` or stalled state.
- **Auth:** Organizer (owner) or Super Admin
- **Response (200):** `{ "success": true, "data": { "status": "processing" } }`

### `POST /events/:id/invite` & `GET /events/:id/invite`
Generates or retrieves the 6-character invite code for the event.
- **Response (200):**
  ```json
  {
    "success": true,
    "data": {
      "invite_code": "761786",
      "join_url": "https://selfound.app/join/761786"
    }
  }
  ```

### `POST /events/join`
Allows an attendee to join an event using an invite code.
- **Auth:** Authenticated User
- **Request Body:** `{ "invite_code": "761786" }`
- **Response (200):**
  ```json
  {
    "success": true,
    "data": {
      "event_id": "uuid",
      "event_name": "Summer Gala 2026"
    }
  }
  ```

### `POST /events/:id/extension-request`
Submits a request to extend an event's active duration.
- **Auth:** Organizer (owner)
- **Request Body:** `{ "requested_days": 7 }`
- **Response (201):**
  ```json
  {
    "success": true,
    "data": {
      "id": "uuid",
      "status": "pending",
      "requested_days": 7
    }
  }
  ```

### `GET /events/:id/my-photos`
Retrieves matched photos for the authenticated attendee in the specified event.
- **Auth:** Authenticated User (must have joined the event)
- **Response (200):**
  ```json
  {
    "success": true,
    "data": [
      {
        "photo_id": "uuid",
        "drive_file_id": "string",
        "thumbnail_url": "string",
        "similarity_score": 0.88,
        "is_liked": true
      }
    ]
  }
  ```

### `GET /events/:id/photos/:photo_id/image` & `/download`
Proxies and streams high-resolution photo data directly from Google Drive.
- **Auth:** Attendee matched to photo, Organizer, or Super Admin
- **Response:** Raw binary image stream.

### `POST /events/:id/photos/download-all/zip`
Packages and streams all matched photos for the user into a single ZIP archive formatted as `selfound_1.ext`, `selfound_2.ext`, etc.
- **Auth:** Authenticated User
- **Response:** Streaming `application/zip` download.

### `POST /events/:id/photos/:photoId/like` & `DELETE .../like`
Toggles an attendee's favorite status on a matched photo.
- **Response (200):** `{ "success": true, "data": { "is_liked": true } }`

### `GET /events/:id/analytics`
Returns event metrics (photos processed, attendees joined, match rate).
- **Auth:** Organizer (owner) or Super Admin

---

## 3. Organizer Endpoints (`/organizer`)

### `POST /organizer/organizer-requests`
Public access application form submitted by prospective organizers.
- **Auth:** Public (Unauthenticated)
- **Request Body:**
  ```json
  {
    "full_name": "Jane Doe",
    "email": "jane@studio.com",
    "phone": "+1234567890",
    "company_name": "Jane Doe Photography",
    "estimated_events": 10
  }
  ```
- **Response (201):** `{ "success": true, "data": { "status": "pending" } }`

### `POST /organizer/renewal-request`
Organizer requests additional event quotas or subscription extension.
- **Auth:** Organizer
- **Request Body:** `{ "requested_events": 10, "notes": "Wedding season top-up" }`
- **Response (200):** `{ "success": true, "data": { "status": "submitted" } }`

### `GET /organizer/end-users`
Retrieves an aggregated list of attendees across all events owned by the organizer.
- **Auth:** Organizer
- **Response (200):**
  ```json
  {
    "success": true,
    "data": [
      {
        "user_id": "uuid",
        "full_name": "Alex Smith",
        "email": "alex@example.com",
        "phone": "+1987654321",
        "event_id": "uuid",
        "event_name": "Summer Gala 2026",
        "joined_at": "2026-09-20T14:30:00Z",
        "matched_photos_count": 14
      }
    ]
  }
  ```

---

## 4. Super Admin Endpoints (`/super-admin`)

### `GET /super-admin/events`
Returns all events across the platform with owner details and status.

### `GET /super-admin/extension-requests`
Lists pending and historical event extension requests.

### `POST /super-admin/extension-requests/:id/approve`
Approves an extension request, updates `events.expires_at`, and marks request `approved`.

### `POST /super-admin/extension-requests/:id/reject`
Rejects an event extension request.

### `GET /super-admin/users`
Lists platform users with role filters and pagination.

### `PUT /super-admin/users/:id/role`
Updates a user's role (`super_admin`, `organizer`, `user`).

### `DELETE /super-admin/users/:id`
Deletes a user account and associated resources.

### `GET /super-admin/organizer-requests`
Lists prospective organizer applications.

### `POST /super-admin/organizer-requests/:id/quote`
Sends a price quote and generates a Razorpay payment link.
- **Request Body:** `{ "quote_amount": 299, "notes": "Pro Tier - 25 Events" }`

### `POST /super-admin/organizer-requests/:id/reject`
Rejects an organizer request.

### `POST /super-admin/organizers`
Manually provisions an organizer account with initial `event_cap` and `subscription_expires_at`.

### `GET /super-admin/organizers/:id/dashboard`
Returns detailed metrics, quota consumption, and events for a specific organizer.

### `PUT /super-admin/organizers/:id/subscription`
Updates an organizer's `event_cap`, `subscription_expires_at`, or `subscription_status`.

---

## 5. Users (`/users`)

### `GET /users/profile`
Fetches profile information for the authenticated user.

### `PUT /users/profile`
Updates profile details (name, phone).

### `PUT /users/profile/face-photos`
Uploads updated reference photo(s) and recomputes facial embeddings.

---

## 6. Webhooks (`/webhooks`)

### `POST /webhooks/razorpay`
Receives payment event notifications from Razorpay (`payment.captured`, `order.paid`).
- **Security:** Verifies `x-razorpay-signature` against raw payload using `RAZORPAY_WEBHOOK_SECRET`.
- **Behavior:** Idempotently increments `event_cap`, extends `subscription_expires_at`, and sets `subscription_status = 'active'`.

---

## 7. Internal ML Worker API (`ml-worker`)

Private internal service running on port 7860/8000, called exclusively by the backend service.

### `POST /sync-event`
- **Request:** `{ "event_id": "uuid", "drive_folder_id": "string" }`
- **Action:** Downloads photos from Drive via service account, runs InsightFace `buffalo_s`, persists embeddings to `photo_face_embeddings`, and generates matches in `user_event_matches`.

### `POST /process-profile`
- **Request:** `{ "user_id": "uuid", "image_url": "string" }`
- **Action:** Computes 512d face vector from reference photo and writes to `users.face_profile_embedding`.
