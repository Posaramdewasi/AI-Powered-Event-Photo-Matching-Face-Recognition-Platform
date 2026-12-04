# Selfound — Feature Tickets

This document outlines the milestones and engineering tickets for the Selfound platform, reflecting all completed core deliverables and architecture enhancements.

---

## Milestone 0 — Architecture, Database & Multi-Cloud Deployment Setup
*Status: Completed*

- [x] **T0.1: Database Schema & Migration Pipeline**
  - Implement PostgreSQL schema in Supabase with `pgvector` and custom ENUMs (`user_role`, `subscription_status`, `event_status`, etc.).
  - Set up automated migration tracking under `supabase/migrations/`.
- [x] **T0.2: Service Account & Google Drive Access**
  - Configure Google Cloud Console Service Account credentials (`service-account.json`).
  - Implement backend Google Drive API v3 client (`backend/src/services/drive.js`).
- [x] **T0.3: Multi-Cloud Deployment Configurations**
  - Configure `render.yaml` for Node.js backend web service.
  - Configure `frontend/vercel.json` for React/Vite SPA routing rewrites.
  - Author `ml-worker/Dockerfile` with OpenCV headless libraries and Hugging Face Spaces port 7860 compatibility.

---

## Milestone 1 — Unified Auth, Biometrics & Face Profile Onboarding
*Status: Completed*

- [x] **T1.1: Unified Auth System**
  - Support login and registration via both Email + Password and Phone Number + Password.
  - Implement role-based JWT verification middleware (`backend/src/middleware/auth.js`).
- [x] **T1.2: Biometric Terms & Conditions Consent Modal**
  - Author exhaustive `TermsModal.jsx` for biometric data processing and privacy consent.
  - Enforce mandatory terms agreement during signup flow.
- [x] **T1.3: Reference Face Profile Extraction**
  - Implement `POST /auth/signup` handling reference selfie photo upload.
  - Trigger ML Worker `POST /process-profile` to compute and store 512d face vector embedding in `users.face_profile_embedding`.
  - Implement polling endpoint `GET /auth/face-profile-status`.

---

## Milestone 2 — Organizer Subscriptions, Quota Enforcement & Event Creation
*Status: Completed*

- [x] **T2.1: Organizer Subscription Engine**
  - Add subscription fields to `users` (`event_cap`, `events_used`, `subscription_expires_at`, `subscription_status`).
  - Implement quota validation in `POST /events` rejecting requests if quota exceeded or subscription expired.
- [x] **T2.2: Event Creation Flow with Google Drive Link**
  - Implement event creation validating Google Drive folder accessibility via Service Account.
  - Automatically increment `events_used` and trigger asynchronous ML folder indexing.
- [x] **T2.3: 6-Character Invite Code Generation**
  - Generate unique 6-character invite codes and direct join links (`POST /events/:id/invite`).
- [x] **T2.4: Removal of Legacy Photographer Role**
  - Drop `photographer_applications` and remove `photographer` role from enum.
  - Consolidate all event creation and management under the Organizer role.

---

## Milestone 3 — Memory-Optimized ML Worker & InsightFace Pipeline
*Status: Completed*

- [x] **T3.1: InsightFace Buffalo_S Face Detection & Embedding Extraction**
  - Build FastAPI indexing service (`ml-worker/src/api/sync_event.py`).
  - Extract 512d embeddings for all detected faces and persist to `photo_face_embeddings`.
- [x] **T3.2: Memory Optimization for <512MB RAM Constraints**
  - Implement aggressive garbage collection (`gc.collect()`), batch processing, and ONNX Runtime CPU inference to ensure stability on free cloud tiers.
- [x] **T3.3: Vector Cosine Similarity Matching**
  - Run matching between registered attendee embeddings and event photo embeddings, inserting matches into `user_event_matches`.

---

## Milestone 4 — Attendee Matching, Interactive Gallery & Fast ZIP Download
*Status: Completed*

- [x] **T4.1: Join Event Flow**
  - Implement `POST /events/join` supporting code entry, direct URLs, and QR code scans.
- [x] **T4.2: Personal Gallery Experience**
  - Build responsive dark-mode gallery displaying matched photos.
  - Stream high-resolution images securely from Google Drive via backend proxy.
- [x] **T4.3: Photo Liking & Favoriting**
  - Implement like/favorite toggle (`POST /events/:id/photos/:photoId/like`) updating `user_event_matches.is_liked`.
- [x] **T4.4: High-Speed Streaming Bulk ZIP Download**
  - Implement `POST /events/:id/photos/download-all/zip` utilizing `archiver` v8.
  - Format zip entries as `selfound_1.ext`, `selfound_2.ext`, etc., streaming directly to the browser.

---

## Milestone 5 — Event Extension Lifecycle & Super Admin Governance
*Status: Completed*

- [x] **T5.1: Event Extension Request Flow**
  - Create `event_extension_requests` table and status enum.
  - Implement organizer request submission (`POST /events/:id/extension-request`).
- [x] **T5.2: Super Admin Extension Approval Queue**
  - Build Super Admin review queue with one-click Approve (`POST /super-admin/extension-requests/:id/approve`) and Reject endpoints.
  - Automatically update `events.expires_at` upon approval.
- [x] **T5.3: Hourly Expiration Cron**
  - Implement background cron in `backend/src/index.js` checking and marking expired events hourly.
- [x] **T5.4: Super Admin Management Dashboard**
  - Implement organizer quota management, event oversight, ML sync retries, and user governance.

---

## Milestone 6 — Organizer End-Users Directory & Razorpay Payment Automation
*Status: Completed*

- [x] **T6.1: Organizer End-Users Data Tab**
  - Implement `GET /organizer/end-users` aggregating attendee names, emails, phone numbers, and match counts across an organizer's events.
  - Add interactive table and export capabilities to `OrganizerDashboard.jsx`.
- [x] **T6.2: Prospective Organizer Application & Quotes**
  - Build public `/request-access` form (`POST /organizer/organizer-requests`).
  - Implement admin quote generation and payment link creation (`POST /super-admin/organizer-requests/:id/quote`).
- [x] **T6.3: Razorpay Webhook Provisioning**
  - Implement `POST /webhooks/razorpay` with HMAC SHA256 signature verification.
  - Automatically provision and top-up organizer quotas upon confirmed payment.
