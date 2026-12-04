# Selfound — Technical Architecture

## 1. System Overview

Selfound is composed of distinct, decoupled services designed to operate independently and scale cleanly:

```
┌─────────────────────────────────────────────────────────────┐
│                    React 19 / Vite SPA                      │
│                  (Hosted on Vercel)                         │
└──────────────┬──────────────────────────────┬───────────────┘
               │ Direct Auth & Reads           │ REST API Calls
               ▼                              ▼
┌─────────────────────────────┐    ┌──────────────────────────┐
│       Hosted Supabase       │    │     Node.js Backend      │
│  - PostgreSQL + pgvector    │◄───┤  - Express 5 REST API    │
│  - Row Level Security (RLS) │    │  - Drive Proxy & ZIP     │
│  - Storage (Face Profiles)  │    │  - Quotas & Expiry Cron  │
│  - Supabase Auth            │    │  - Razorpay Webhooks     │
└──────────────▲──────────────┘    └────────────┬─────────────┘
               │ Embeddings / Matches           │ Trigger Sync
               │                                ▼
┌──────────────┴──────────────┐    ┌──────────────────────────┐
│      ML Face Worker         │    │       Google Drive       │
│  - FastAPI / Python 3.10    │    │  - Event Photos Storage  │
│  - InsightFace (buffalo_s)  │◄───┤  - Authenticated via     │
│  - Memory-Optimized (<512MB)│    │    Service Account JSON  │
└─────────────────────────────┘    └──────────────────────────┘
```

---

## 2. Core Architectural Principles

### 2.1 Decoupled High Availability
The failure or offline status of the ML Worker must never degrade core user experiences:
- **Available without ML Worker:** User login, profile updates, browsing joined events, viewing already-matched photos, streaming individual images from Google Drive, and generating fast ZIP downloads.
- **Requires ML Worker:** Initial event photo indexing (extracting 512d embeddings from a new Drive folder) and initial face profile vector extraction.

### 2.2 Zero Redundant Photo Storage
Selfound **never** duplicates high-resolution event photos in its own storage buckets. All event photos remain in the organizer's Google Drive folder.
- The platform stores only metadata: Drive file IDs, MIME types, and 512-dimensional facial recognition vectors in `pgvector`.
- Full-resolution photos are streamed on-demand through backend proxy routes using a Google Cloud Service Account.

### 2.3 Strict Quota & Expiration Enforcement
- Organizers operate under explicit quotas: `event_cap` (total events allowed) and `subscription_expires_at` (expiration timestamp).
- Backend validates quotas before any event creation or Drive scanning commences.
- An automated hourly cron job in the backend checks for events where `expires_at < now()` and transitions their status to `expired`.

---

## 3. Subsystems in Detail

### 3.1 Web Application (Frontend)
- **Framework:** React 19 bootstrapped with Vite.
- **Styling & Motion:** Tailwind CSS with Framer Motion.
- **Routing:** Role-gated route guards (`RoleGuard`, `SuperAdminGuard`) separating Public, Protected, Organizer, and Super Admin views.
- **Hosting:** Vercel with SPA routing rewrite configuration (`frontend/vercel.json`).

### 3.2 Backend REST API (`backend/`)
- **Runtime:** Node.js 18+ / Express 5.
- **Responsibilities:**
  - Organizer subscription validation and event lifecycle management.
  - Streaming Google Drive photo previews and fast ZIP downloads using `archiver` v8.
  - Razorpay webhook verification and automated subscription provisioning.
  - Hourly background cron monitoring expired events.
- **Hosting:** Render Web Service defined in `render.yaml`.

### 3.3 ML Face Recognition Worker (`ml-worker/`)
- **Runtime:** Python 3.10+ / FastAPI / Uvicorn.
- **Model:** InsightFace (`buffalo_s` model pack) with ONNX Runtime.
- **Vector Dimensions:** 512-dimensional floating-point embeddings.
- **Memory Optimization:** Aggressive memory tuning to run reliably within constrained free-tier environments (<512MB RAM), utilizing explicit garbage collection (`gc.collect()`), batching, and lightweight headless OpenCV (`libgl1`, `libglib2.0-0`).
- **Hosting:** Docker container exposed on port 7860 (Hugging Face Spaces compatible) or Render.

### 3.4 Hosted Supabase
- **System of Record:** PostgreSQL 15+ equipped with the `pgvector` extension for storing and querying 512d face embeddings using cosine distance (`<=>`).
- **Row Level Security (RLS):** Strictly isolates data across roles: `super_admin`, `organizer`, and `user`.
- **Storage:** `face_profiles` bucket for user reference selfie uploads.

### 3.5 External Integrations
- **Google Drive API:** Accessed server-side via Google Cloud Service Account credentials (`service-account.json`) to read organizer folders without requiring individual OAuth login flows from attendees.
- **Razorpay:** Handles organizer subscription payments; payment status updates trigger secure webhook processing.
