# Selfound — Addendum 01: Super Admin & Organizer Subscription Model

**Status: Fully Implemented & Integrated.** This addendum defines the business model, role structure, and quota mechanics introduced to transition Selfound from a simple event utility to a commercial SaaS platform.

---

## 1. Executive Summary

Selfound operates on a B2B subscription model:
- **Organizers** (event planners, agencies, photo studios) purchase or are provisioned event quotas (`event_cap`) and an active time window (`subscription_expires_at`).
- **Super Admins** manage organizer lifecycles, send price quotes, provision accounts, and approve event extension requests.
- **Attendees** always use Selfound for free to retrieve and download their personal event photos.

> **Key Architectural Evolution:** While early conceptual drafts contemplated an intermediate "Photographer" sub-role invited by organizers, the production architecture consolidated all event ownership directly under the **Organizer**. Organizers create events, link Google Drive folders, and manage attendee engagement directly, removing unnecessary operational hierarchy.

---

## 2. Updated Role Hierarchy

```
┌────────────────────────────────────────────────────────┐
│                      Super Admin                       │
│  - Full platform governance & global event oversight   │
│  - Organizer quoting, manual provisioning & quotas     │
│  - Event extension approvals / rejections              │
└───────────────────────────┬────────────────────────────┘
                            │ manages
                            ▼
┌────────────────────────────────────────────────────────┐
│                       Organizer                        │
│  - Subscribes to event capacity (event_cap)            │
│  - Creates events linked to Google Drive folders       │
│  - Shares invite codes & tracks "End-Users Data"       │
│  - Requests event extensions for expiring events       │
└───────────────────────────┬────────────────────────────┘
                            │ invites
                            ▼
┌────────────────────────────────────────────────────────┐
│                    User (Attendee)                     │
│  - Free registration with face profile & terms consent │
│  - Joins events via 6-character code / QR link         │
│  - Views matched photos, likes, & downloads fast ZIP   │
└────────────────────────────────────────────────────────┘
```

---

## 3. Subscription & Quota Mechanics

### 3.1 Organizer Quota Fields (on `users` table)
- `event_cap` (integer): Total number of events the organizer is permitted to create.
- `events_used` (integer): Number of events created so far against the cap.
- `subscription_expires_at` (timestamptz): Subscription validity cutoff date.
- `subscription_status` (`active` | `suspended`): Account status flag.

### 3.2 Event Creation Guardrails
When an organizer calls `POST /events`, the backend strictly enforces:
1. `subscription_status == 'active'`
2. `subscription_expires_at > now()`
3. `events_used < event_cap`

If any condition is violated, the request is rejected with `403 SUBSCRIPTION_LIMIT_REACHED` or `403 SUBSCRIPTION_EXPIRED` before any Google Drive processing or ML indexing occurs. Upon successful event creation, `events_used` increments by 1.

---

## 4. The Request → Quote → Pay → Auto-Provision Lifecycle

1. **Application:** Prospective organizer submits `/request-access` (`POST /organizer/organizer-requests`).
2. **Review & Quote:** Super Admin reviews the request at `/super-admin`, assigns a price, and generates a payment link (`POST /super-admin/organizer-requests/:id/quote`).
3. **Payment:** The applicant completes payment via Razorpay.
4. **Automated Webhook Provisioning:** Razorpay sends a webhook (`POST /webhooks/razorpay`) with `x-razorpay-signature`. The backend validates the HMAC SHA256 signature, provisions the organizer account with the agreed `event_cap`, calculates `subscription_expires_at`, and activates the account.

---

## 5. Event Extension Request Lifecycle

When an event's active window (e.g. 72 hours) expires or is near expiration, attendees may still need access to their photos:
1. Organizer clicks **"Request Extension"** on their event details page, submitting the number of additional days needed (`POST /events/:id/extension-request`).
2. A record is created in `event_extension_requests` with status `pending`.
3. Super Admin reviews the request in the **Extension Requests** tab of the Super Admin dashboard.
4. Upon approval (`POST /super-admin/extension-requests/:id/approve`), the backend adds the requested days to `events.expires_at`, records `extended_by`, and marks the request `approved`.
