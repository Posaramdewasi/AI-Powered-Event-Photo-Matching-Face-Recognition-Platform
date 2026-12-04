# Selfound Deployment Guide

This guide covers deploying the three core services of Selfound:
1. **Frontend:** React 19 / Vite SPA on **Vercel**
2. **Backend API:** Node.js / Express Web Service on **Render**
3. **ML Worker:** Python / FastAPI Service on **Hugging Face Spaces** or **Render**
4. **Database & Auth:** PostgreSQL + `pgvector` on **Supabase**

---

## 1. Database Setup (Supabase)

1. **Create Project:** Sign in to [Supabase](https://supabase.com/) and create a new project.
2. **Enable pgvector:** Open the SQL Editor and ensure the vector extension is enabled:
   ```sql
   CREATE EXTENSION IF NOT EXISTS vector;
   ```
3. **Execute Schema:** Run the full `schema.sql` file in the Supabase SQL Editor.
4. **Storage Bucket:** Create a bucket named `face_profiles` in **Storage**. Set public access to disabled (access managed via service role).
5. **Collect Keys:** Go to **Project Settings > API** and copy:
   - `Project URL`
   - `anon` public key
   - `service_role` secret key

---

## 2. Frontend Deployment (Vercel)

The frontend is deployed to Vercel with automatic single-page application (SPA) routing via `frontend/vercel.json`.

1. Import your GitHub repository into [Vercel](https://vercel.com/).
2. **Root Directory:** Set to `frontend`.
3. **Framework Preset:** Select `Vite`.
4. **Environment Variables:**
   - `VITE_SUPABASE_URL`: Your Supabase Project URL.
   - `VITE_SUPABASE_ANON_KEY`: Your Supabase `anon` key.
   - `VITE_API_URL`: Your deployed backend URL (e.g. `https://instantpic-backend.onrender.com`).
5. **Deploy:** Click **Deploy**. Vercel will build and serve the application with client-side route rewrites.

---

## 3. Backend Deployment (Render)

The backend is configured as a Node.js web service defined in `render.yaml`.

### Manual Render Setup (or via Blueprint):
1. Create a new **Web Service** on [Render](https://render.com/) linked to your repository.
2. **Root Directory:** `backend`
3. **Environment:** `Node`
4. **Build Command:** `npm install`
5. **Start Command:** `npm start`
6. **Environment Variables:**
   - `PORT`: `3000` (Render binds automatically)
   - `SUPABASE_URL`: Your Supabase Project URL
   - `SUPABASE_SERVICE_ROLE_KEY`: Your Supabase `service_role` secret
   - `ML_WORKER_URL`: The URL of your deployed ML Worker
   - `FRONTEND_URL`: Your Vercel frontend URL
   - `RAZORPAY_KEY_ID`: Your Razorpay Key ID
   - `RAZORPAY_KEY_SECRET`: Your Razorpay Key Secret
   - `RAZORPAY_WEBHOOK_SECRET`: Webhook secret from your Razorpay Dashboard
   - `GOOGLE_SERVICE_ACCOUNT_KEY`: The JSON string content of your `service-account.json`
7. Click **Create Web Service**.

---

## 4. ML Worker Deployment (Docker / Hugging Face Spaces or Render)

The ML Worker requires OpenCV and InsightFace dependencies. It is packaged in `ml-worker/Dockerfile` and optimized to run within 512MB RAM.

### Option A: Hugging Face Spaces (Recommended for Free Tier)
1. Create a new Space on [Hugging Face](https://huggingface.co/spaces).
2. **Space SDK:** Choose **Docker > Blank**.
3. Push the contents of `ml-worker/` to the Space repository.
4. The Dockerfile exposes port `7860` (`CMD ["sh", "-c", "uvicorn src.main:app --host 0.0.0.0 --port ${PORT:-7860}"]`).
5. In **Space Settings > Variables and secrets**, add:
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `GOOGLE_SERVICE_ACCOUNT_KEY` (stringified JSON)

### Option B: Render (via Docker)
1. Create a new Web Service on Render.
2. Choose **Docker** as the runtime, with Docker context pointing to `ml-worker`.
3. Add the required environment variables.

---

## 5. Razorpay Webhook Configuration

1. In your [Razorpay Dashboard](https://dashboard.razorpay.com/), go to **Settings > Webhooks**.
2. Click **Add New Webhook**.
3. Set Webhook URL to: `https://<your-backend-url>/webhooks/razorpay`.
4. Enter your `RAZORPAY_WEBHOOK_SECRET`.
5. Select active events: `payment.captured` and `order.paid`.
6. Save webhook.

---

## 6. Post-Deployment Verification

1. **Test Attendee Signup:** Register a test user with a face selfie and verify that `face_profile_status` transitions from `processing` to `ready`.
2. **Test Organizer Flow:** Create an event with a public Google Drive folder, verify that photo sync indexes faces, and test joining via the generated invite code.
3. **Verify Bulk ZIP Download:** Confirm that clicking "Download All as ZIP" streams a valid archive containing the attendee's matched photos.
