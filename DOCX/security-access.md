# Selfound — Security & Access Control

## 1. Authentication & Identity Management

- **Provider:** Supabase Auth (Email / Phone + Password) with secure JSON Web Tokens (JWT).
- **Session Handling:** Automatic token storage and refreshing managed by the Supabase client SDK.
- **Unified Login:** Attendees and organizers can log in using either their registered email address or phone number combined with their password.
- **Biometric Consent:** Users must explicitly accept the biometrics consent agreement via the mandatory `TermsModal` during registration before face profile extraction is initiated.

---

## 2. Role & Permission Matrix

The platform enforces a strict 3-tier role hierarchy:

| Permission / Action | User (Attendee) | Organizer | Super Admin |
|---|:---:|:---:|:---:|
| Sign up & create face profile | ✅ | ✅ | ✅ |
| Join event via invite code / link | ✅ | ✅ | ✅ |
| View own matched photos | ✅ | ✅ | ✅ |
| Like / favorite matched photos | ✅ | ✅ | ✅ |
| Download matched photos (single / ZIP) | ✅ | ✅ | ✅ |
| Submit organizer access request | ✅ | — | — |
| Create events (subject to cap & active subscription) | ❌ | ✅ | ✅ |
| Edit / delete own events | ❌ | ✅ | ✅ |
| View End-Users Data for own events | ❌ | ✅ | ✅ |
| Submit event extension request | ❌ | ✅ (own events) | — |
| Approve / reject event extension requests | ❌ | ❌ | ✅ |
| Review organizer requests & send quotes | ❌ | ❌ | ✅ |
| Manually adjust event caps & subscriptions | ❌ | ❌ | ✅ |
| View all platform events & manage users | ❌ | ❌ | ✅ |

---

## 3. Row Level Security (RLS) Policies

All PostgreSQL tables enforce Row Level Security:

### 3.1 `users`
- `SELECT`: Users can view their own record. Super Admins can view all records. Organizers can view attendees who joined their events via `GET /organizer/end-users`.
- `UPDATE`: Users can update their own personal details. Super Admins can modify any user's role or subscription parameters.

### 3.2 `events`
- `SELECT`: Event owners (organizers) can view their events. Attendees who have joined via `event_user_joins` can view event metadata. Super Admins can view all events.
- `INSERT`: Allowed only if the user has role `organizer` or `super_admin`, has `subscription_status = 'active'`, `subscription_expires_at > now()`, and `events_used < event_cap`.
- `UPDATE` / `DELETE`: Scoped to event owner or Super Admin.

### 3.3 `user_event_matches`
- `SELECT`: Scoped strictly to `user_id = auth.uid()` or the event owner. Attendees can never query or view photo matches belonging to other attendees.
- `UPDATE`: Scoped to `user_id = auth.uid()` to toggle `is_liked`.

### 3.4 `event_extension_requests`
- `INSERT`: Organizers can insert extension requests for events they own (`requested_by = auth.uid()`).
- `SELECT`: Organizers can view their own requests; Super Admins can view all requests.
- `UPDATE`: Restricted to Super Admins (`is_super_admin()`).

### 3.5 `organizer_requests`
- `INSERT`: Public (unauthenticated prospective organizers can submit applications).
- `SELECT` / `UPDATE`: Restricted to Super Admins.

---

## 4. Google Drive & Photo Security

- **Credential Isolation:** The Google Cloud Service Account private key (`service-account.json`) is stored strictly on the backend and ML worker servers. It is **never** sent to the client browser or exposed in frontend bundles.
- **Authenticated Photo Streaming:** Attendees do not receive direct raw access to the organizer's Google Drive folder. Instead:
  1. The attendee requests an image through the backend (`/events/:id/photos/:photo_id/image`).
  2. The backend verifies that a record exists in `user_event_matches` for that `user_id` and `photo_id`.
  3. If authorized, the backend streams the image bytes from Google Drive directly to the client.
- **Bulk ZIP Download Protection:** `POST /events/:id/photos/download-all/zip` verifies every requested photo against the user's matched set before packaging it into the ZIP stream.

---

## 5. Webhook Security

- **HMAC SHA256 Signature Verification:** Every incoming request to `POST /webhooks/razorpay` is validated by comparing the `x-razorpay-signature` header against a computed HMAC SHA256 hash of the raw request payload (`req.rawBody`) using `RAZORPAY_WEBHOOK_SECRET`.
- **Replay Protection & Idempotency:** The webhook handler tracks transaction IDs to prevent double-crediting quotas or duplicate subscription extensions upon retried webhooks.

---

## 6. Rate Limiting & Proxy Configuration

- **Reverse Proxy Trust:** Backend sets `app.set('trust proxy', 1)` to ensure `express-rate-limit` accurately captures client IP addresses behind Vercel, Render, or Cloudflare proxies.
- **API Throttling:** Protects sensitive endpoints (such as `/auth/signup`, `/auth/login`, and `/events/join`) from brute-force attempts.
