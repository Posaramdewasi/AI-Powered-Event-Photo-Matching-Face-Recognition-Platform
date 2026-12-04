# Selfound — Addendum 02: Schema, API & Security Changes for Subscriptions

**Status: Fully Implemented & Refined.** This document details the technical implementation, schema modifications, API contracts, and security rules accompanying the subscription and governance model.

---

## 1. Schema Modifications Summary

### 1.1 `user_role` Enum & `users` Table
- `user_role` enum finalized as: `'super_admin'`, `'organizer'`, `'user'`.
- Legacy `photographer` role removed via migration `20260923000000_remove_photographer_logic.sql`.
- Added subscription attributes to `users`:
  ```sql
  ALTER TABLE public.users
    ADD COLUMN event_cap int DEFAULT NULL,
    ADD COLUMN events_used int DEFAULT 0,
    ADD COLUMN subscription_expires_at timestamptz DEFAULT NULL,
    ADD COLUMN subscription_status subscription_status DEFAULT 'active',
    ADD COLUMN created_by uuid REFERENCES public.users(id) ON DELETE SET NULL;
  ```
- Dropped legacy `owning_organizer_id` column.

### 1.2 `organizer_requests` Table
Tracks public access requests, quotes, and payment link identifiers:
```sql
CREATE TYPE organizer_request_status AS ENUM ('pending', 'quoted', 'approved', 'rejected');

CREATE TABLE public.organizer_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name text NOT NULL,
  email text NOT NULL,
  phone text NOT NULL,
  company_name text,
  estimated_events integer NOT NULL DEFAULT 1,
  status organizer_request_status NOT NULL DEFAULT 'pending',
  quote_amount numeric,
  payment_link_id text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
```

### 1.3 `event_extension_requests` Table
Added via migration `20260922155400_add_event_extension_requests.sql`:
```sql
CREATE TYPE extension_request_status AS ENUM ('pending', 'approved', 'rejected');

CREATE TABLE public.event_extension_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
  requested_by uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  requested_days integer NOT NULL,
  status extension_request_status NOT NULL DEFAULT 'pending',
  reviewed_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
```

### 1.4 Dropped Tables
- `photographer_applications` table was dropped permanently.

---

## 2. API Endpoints Summary

### 2.1 Public & Organizer Access
- `POST /organizer/organizer-requests`: Public unauthenticated form submission.
- `POST /organizer/renewal-request`: Authenticated renewal/top-up submission.
- `GET /organizer/end-users`: Retrieves attendee contact details and match statistics across organizer's events.

### 2.2 Super Admin Management
- `GET /super-admin/organizer-requests`: Lists pending access applications.
- `POST /super-admin/organizer-requests/:id/quote`: Generates Razorpay payment link.
- `POST /super-admin/organizer-requests/:id/reject`: Rejects application.
- `POST /super-admin/organizers`: Manually provisions an organizer with quota and expiry.
- `PUT /super-admin/organizers/:id/subscription`: Updates `event_cap`, `subscription_expires_at`, or `subscription_status`.
- `GET /super-admin/extension-requests`: Lists pending event extension requests.
- `POST /super-admin/extension-requests/:id/approve`: Extends event expiry and marks approved.
- `POST /super-admin/extension-requests/:id/reject`: Rejects extension request.

### 2.3 Webhooks
- `POST /webhooks/razorpay`: Validates `x-razorpay-signature` against `req.rawBody` using `RAZORPAY_WEBHOOK_SECRET` and auto-provisions or tops up organizer accounts.

---

## 3. Security & Row Level Security (RLS)

- **Super Admin Scope:** Super Admins have platform-wide access to all tables via helper function `is_super_admin()`.
- **Organizer Scope:** Organizers can only select, update, and delete events where `owner_id = auth.uid()`.
- **Attendee Scope:** Attendees can only view photos matched to their own user ID (`user_id = auth.uid()`).
- **Webhook Protection:** Server-to-server signature validation prevents unauthorized account provisioning.
