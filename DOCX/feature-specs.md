# Selfound — Feature Specifications

This document defines the functional behavior of every feature implemented across Selfound, organized by user role and domain.

---

## Part 1: Attendee (Guest / User) Features

### 1.1 Account Registration & Face Profile Onboarding
- **Form Inputs:** Full Name, Phone Number, Email, Password, and a reference selfie photo upload.
- **Biometric Terms Consent:** An interactive `TermsModal` opens prior to form completion. Users must explicitly accept the terms detailing how biometric embeddings are computed and protected. Registration cannot proceed without consent.
- **Processing Pipeline:**
  1. Frontend submits `multipart/form-data` to `POST /auth/signup`.
  2. The backend creates the Supabase Auth user record, stores profile attributes, and triggers the ML Worker `POST /process-profile`.
  3. The ML Worker uses InsightFace `buffalo_s` to locate the face and extract a 512-dimensional vector embedding.
  4. The embedding is stored in `users.face_profile_embedding` and `face_profile_processed_at` is updated.
- **Status Polling:** Frontend polls `GET /auth/face-profile-status` showing a calm loading indicator until status transitions to `ready` or `failed`.

### 1.2 Unified Login
- Supports credential login using either **Email + Password** or **Phone Number + Password**.
- The backend resolves phone numbers to the associated account credentials, enabling friction-free sign-in.

### 1.3 Joining an Event
- **Entry Methods:**
  - Direct URL: `https://selfound.app/join/:code`
  - QR Code: Resolves to the direct join URL.
  - Manual Code Entry: A 6-character alphanumeric input on the homepage or Join page.
- **Behavior:**
  - If unauthenticated, user is prompted to sign in or sign up first; the destination invite code is preserved across auth redirects.
  - Submitting code invokes `POST /events/join`.
  - Creates a row in `event_user_joins` and redirects the user to `EventGalleryPage`.

### 1.4 Personal Event Gallery & Face Matching
- Upon entering an event gallery, the application retrieves the attendee's matched photos (`GET /events/:id/my-photos`).
- **Matching Algorithm:** The database performs a vector cosine similarity query comparing the attendee's `face_profile_embedding` against all `photo_face_embeddings` indexed for that event.
- **Rendering:** Displays matched photos in a gallery grid. High-resolution photos stream directly from the linked Google Drive folder via authenticated backend proxy endpoints.
- **Empty State:** If no photos match, a clean, reassuring empty state is displayed: *"We haven't found any photos of you in this event yet. Check back soon if the photographer is still uploading!"*

### 1.5 Liking & Favoriting Photos
- Each photo in the gallery features an interactive heart icon.
- Toggling the heart calls `POST /events/:id/photos/:photoId/like` or `DELETE /events/:id/photos/:photoId/like`.
- Updates `user_event_matches.is_liked = true/false` instantly with optimistic UI feedback.

### 1.6 Single Photo & Fast Bulk ZIP Download
- **Individual Download:** Clicking the download icon on any photo streams the high-resolution file directly to the user's device (`GET /events/:id/photos/:photo_id/download`).
- **Bulk ZIP Download:** Clicking **"Download All as ZIP"** triggers `POST /events/:id/photos/download-all/zip`. The backend leverages `archiver` v8 to stream a compressed ZIP archive containing all matched photos formatted as `selfound_1.jpg`, `selfound_2.jpg`, etc., directly to the browser without intermediate server disk caching.

---

## Part 2: Organizer Features

### 2.1 Requesting Organizer Access
- Prospective organizers fill out the public access application form at `/request-access`.
- Submits `full_name`, `email`, `phone`, `company_name`, and `estimated_events` to `POST /organizer/organizer-requests`.
- A pending application record is created in `organizer_requests` for Super Admin review.

### 2.2 Organizer Dashboard & Quota Visibility
- Organizers log into `/organizer`.
- A prominent status header displays quota consumption:
  - **Events Used:** `events_used` count.
  - **Event Cap:** `event_cap` total allowance.
  - **Subscription Expiry:** `subscription_expires_at` date.
  - **Status Badge:** `active` or `suspended`.

### 2.3 Event Creation & Drive Integration
- Organizers click **"+ Create Event"** on their dashboard.
- **Form Inputs:** Event Name, Description (optional), Google Drive Folder URL, and Event Duration (hours).
- **Backend Validation:**
  - Verifies that `subscription_status = 'active'`, `subscription_expires_at > now()`, and `events_used < event_cap`.
  - Parses and verifies the Google Drive Folder ID using the Google Cloud Service Account.
- **Triggering ML Indexing:**
  - Increments `events_used` by 1.
  - Inserts the event record with status `processing`.
  - Dispatches an asynchronous request to the ML Worker (`POST /sync-event`).

### 2.4 Invite Code Generation & Sharing
- Each event automatically generates a unique 6-character alphanumeric code.
- Organizers can view, copy the code, or copy the direct join link to distribute to attendees via messaging or print.

### 2.5 End-Users Data Tab
- Dedicated dashboard tab accessible at `/organizer`.
- Fetches all attendees who joined the organizer's events via `GET /organizer/end-users`.
- Displays an interactive table with attendee names, emails, phone numbers, event joined, join date, and matched photos count.
- Enables organizers to verify guest engagement and export attendance lists.

### 2.6 Event Extension Requests
- If an event has expired or is nearing expiration, the organizer can open the event and submit an extension request (`POST /events/:id/extension-request`).
- Specifies the number of additional days needed. The request is queued in `event_extension_requests` for Super Admin action.

### 2.7 Subscription Renewal & Top-Up
- Organizers can submit a renewal request (`POST /organizer/renewal-request`) when running low on event credits, alerting the administrative team to issue a top-up quote.

---

## Part 3: Super Admin Features

### 3.1 Platform Overview
- Super Admins access `/super-admin`.
- High-level platform telemetry: total active events, total registered users, total organizers, and system health status.

### 3.2 Organizer Subscriptions & Provisioning
- **Quotes & Requests Tab:** Super Admins inspect incoming organizer applications. They can enter a pricing quote and generate a Razorpay payment link (`POST /super-admin/organizer-requests/:id/quote`) or reject the request.
- **Organizers Tab:** View all active organizers. Admins can manually provision an organizer, adjust their `event_cap`, extend their `subscription_expires_at`, or suspend their account.

### 3.3 Event Extension Approval Queue
- Dedicated tab displaying all pending extension requests from `event_extension_requests`.
- Admins can review the organizer's reason, requested days, and click **Approve** or **Reject**:
  - **Approve:** Extends `events.expires_at` by the requested number of days, updates `extended_by`, and marks the request `approved`.
  - **Reject:** Marks request `rejected` without altering event expiration.

### 3.4 Global Event & User Governance
- **Events Tab:** Lists every event on the platform. Admins can inspect event status, trigger manual ML retries (`POST /events/:id/retry`), or delete events.
- **Users Tab:** Lists all platform accounts with ability to search, filter by role, promote/demote user roles, or remove accounts.
