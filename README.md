# AI-Powered Event Photo Matching & Face Recognition Platform

AI-Powered Event Photo Matching & Face Recognition Platform. Attendees sign up once with a reference selfie, join events via a 6-character invite code or link, and immediately view and download only the photos they appear in—streamed directly from the organizer's Google Drive.

## Architecture

- **`frontend/`** — React 19 + Vite + Tailwind CSS + Framer Motion SPA (Vercel)
- **`backend/`** — Node.js + Express 5 REST API, Drive streaming proxy, `archiver` v8 ZIP streaming, Razorpay billing & webhooks, hourly expiry cron (Render)
- **`ml-worker/`** — Python + FastAPI + InsightFace (`buffalo_s`) + ONNX Runtime CPU worker tuned for `<512 MB` RAM (Hugging Face Spaces / Render)
- **`supabase/` & `schema.sql`** — PostgreSQL + `pgvector` schema, migrations, storage bucket, and Row Level Security policies
- **`DOCX/`** — Full product, architecture, schema, API, security, and deployment specifications

## Quick Local Setup

See [DOCX/setup.md](DOCX/setup.md) and [DOCX/deployment.md](DOCX/deployment.md) for full instructions.

1. Run `schema.sql` in your Supabase SQL Editor and verify the `face_profiles` storage bucket exists.
2. Place your Google Cloud Service Account key at `./service-account.json`.
3. Copy each service's `.env.example` to `.env` and fill in your credentials:
   - `frontend/.env.example` → `frontend/.env`
   - `backend/.env.example` → `backend/.env`
   - `ml-worker/.env.example` → `ml-worker/.env`
4. Start the three services:
   - Backend: `cd backend && npm install && npm run dev` (`http://localhost:3000`)
   - ML Worker: `cd ml-worker && python -m venv venv && venv\Scripts\activate && pip install -r requirements.txt && uvicorn src.main:app --host 0.0.0.0 --port 8000 --reload`
   - Frontend: `cd frontend && npm install && npm run dev` (`http://localhost:5173`)

