# Selfound — Product Requirements Document

## 1. Product Vision

Selfound is a face-matching photo platform for events. When an event host or photographer shoots an event — a wedding, a gala, a concert, or a corporate offsite — they capture hundreds or thousands of photos, but any single attendee only appears in a fraction of them. Selfound eliminates the manual scrolling: an attendee signs up once, uploads a reference face photo, accepts biometrics terms, and from then on, every event they join automatically surfaces only the photos they are actually in.

The product is not a generic photo dump or drive link. It is a personal photo *concierge* — attendees never search, never filter, and never scroll through hundreds of images looking for themselves. They enter an event code, and their photos are immediately revealed.

**Positioning brief:** The platform feels less like a utility and more like browsing a private gallery or members' lounge. The visitor feels like someone who already has access to everything worth having, casually looking at what is already theirs — dark aesthetic, restrained gold accents, calm transitions, and zero unnecessary friction.

---

## 2. Target Users & Role Hierarchy

Selfound operates on a streamlined, 3-tier role hierarchy:

| Role | Who they are | What they do on Selfound |
|---|---|---|
| **Super Admin** | Platform owners & operators | Manage organizers, approve quotes, provision quotas (`event_cap`, expiry), review event extension requests, oversee platform health |
| **Organizer** | Event hosts, studio owners, or event planners | Request subscription quotas, create events linked to Google Drive folders, distribute invite codes, track attendee data ("End-Users Data"), request event extensions |
| **User (Attendee)** | Guests who attended the event | Sign up with face profile & accept terms, join events via invite code/link/QR, browse matched photos, like favorites, download single photos or fast ZIP archives |

> **Note on Architecture Evolution:** The original legacy "Photographer" sub-role was consolidated into the **Organizer** role. Organizers directly own events, link Google Drive folders, and manage invite distribution, simplifying the permissions model and removing unnecessary intermediate tiers.

---

## 3. Core User Flows

### 3.1 User (Attendee) — First-Time Flow
1. Receives an event invite via 6-character code, direct link (`/join/:code`), or QR code.
2. Signs up using unified credentials (full name, phone, email, password), uploads a clear reference selfie, and accepts the biometrics Terms & Conditions modal.
3. The ML Worker extracts a 512-dimensional face embedding using InsightFace (`buffalo_s`) and stores it securely.
4. Joins the event; cosine-similarity matching runs against the event's processed photo embeddings.
5. Views only their matched photos in a gallery grid streamed directly from Google Drive.
6. Likes favorite photos and downloads individual photos or all matched photos in a fast, streamed ZIP archive (`selfound_N.ext`).

### 3.2 User (Attendee) — Returning Flow
1. Logs in with phone/email and password.
2. Joins a *new* event using an invite code.
3. No new selfie is needed — their permanent face profile embedding is automatically matched against the new event's photos.

### 3.3 Organizer Flow
1. **Access & Subscription:** Applies for access via public form (`/request-access`). Super Admin reviews the request and sends a quote with a Razorpay payment link. Upon payment, the organizer account is automatically provisioned via webhooks with an `event_cap` and `subscription_expires_at`.
2. **Event Creation:** Organizer logs into the dashboard, names the event, pastes a Google Drive folder link, and sets expiration. Backend verifies subscription status, checks that `events_used < event_cap`, verifies Drive folder access via Service Account, increments `events_used`, and triggers the ML Worker.
3. **Invite Distribution:** Organizer copies the 6-character invite code or direct link to share with attendees.
4. **End-Users Data Oversight:** Organizer monitors attendee signups and downloads participant data (name, email, phone, match count) from the dedicated "End-Users Data" dashboard tab.
5. **Event Extension:** When an event is expiring or has expired, the organizer can submit an extension request (`POST /events/:id/extension-request`), which alerts Super Admin for approval.

### 3.4 Super Admin Flow
1. **Organizer Governance:** Reviews incoming organizer requests, generates quotes, and manages active organizer subscriptions (manually adjusting event caps or expiry dates as needed).
2. **Extension Queue:** Reviews and approves or rejects event extension requests submitted by organizers, automatically updating the event's `expires_at` timestamp.
3. **Global Oversight:** Monitors all platform events, user accounts, and system-wide analytics.

---

## 4. Core Feature Set

- **Unified Authentication:** Phone or email login with password via Supabase Auth.
- **Biometric Face Profile Onboarding:** Single or dual reference photo upload with real-time face detection and mandatory Terms & Conditions modal consent.
- **Organizer Subscription Engine:** Quota-based access control (`event_cap`, `events_used`, `subscription_expires_at`, `subscription_status`) with automated Razorpay webhook provisioning.
- **Google Drive Photo Integration:** Event photos are stored in organizer Google Drive folders and accessed securely via server-side Google Cloud Service Account credentials (no raw photo storage duplication on the platform).
- **Lightweight ML Worker Pipeline:** Fast face detection and 512d vector embedding extraction using InsightFace `buffalo_s` with ONNX Runtime, memory-optimized to run under 512MB RAM.
- **High-Performance Vector Matching:** Postgres `pgvector` cosine similarity matching between attendee embeddings and event photo embeddings.
- **Interactive Event Gallery:** Dark-themed responsive gallery displaying matched photos, photo liking/favoriting, full-screen previews, and instant downloads.
- **Fast Backend ZIP Download:** High-speed streaming ZIP packaging using `archiver` v8, outputting clean formatted filenames (`selfound_1.jpg`, `selfound_2.jpg`, etc.).
- **Event Lifecycle & Expiration Automation:** Active event window (e.g. 48–72 hours or custom duration) monitored by backend hourly cron jobs; automated extension request workflow.
- **Organizer End-Users Directory:** Comprehensive attendee tracking table for event organizers to view and export guest engagement metrics.

---

## 5. Explicitly Out of Scope (Phase 2+)

- In-app photo editing, filters, or retouching tools.
- Public, un-gated social feeds or photo comments.
- Manual face tagging or manual bounding-box overrides by attendees.
- Direct attendee uploads into organizer event albums.
- In-app payment processing for end-attendees (attendee access is always free; only organizers subscribe).
