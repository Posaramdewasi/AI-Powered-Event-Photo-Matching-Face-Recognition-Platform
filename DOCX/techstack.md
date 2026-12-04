# Selfound — Tech Stack

Every technology in the Selfound stack has been deliberately chosen for speed, reliability, and minimal maintenance overhead.

---

## 1. Frontend

| Layer | Choice | Rationale |
|---|---|---|
| **Framework** | **React 19** | Modern UI framework with optimized rendering, transitions, and component lifecycle. |
| **Build Tool** | **Vite** | Sub-second HMR and optimized production bundling. |
| **Styling** | **Tailwind CSS** | Utility-first styling for dark theme and custom color palette (`#0A0A0A`, gold `#C9A867`). |
| **Icons** | **Lucide React** | Consistent, lightweight SVG icon system. |
| **Animation** | **Framer Motion** | Physics-based micro-interactions and modal transitions. |
| **HTTP Client** | **Axios & Supabase JS** | Axios for backend API communication; Supabase client for authentication and session management. |
| **Hosting** | **Vercel** | Edge-accelerated static delivery with SPA rewrites (`vercel.json`). |

---

## 2. Backend API Layer

| Layer | Choice | Rationale |
|---|---|---|
| **Runtime** | **Node.js (v18+)** | High-throughput asynchronous I/O ideal for proxying photo streams. |
| **Framework** | **Express 5** | Lightweight, proven REST API framework with native promise error handling. |
| **Database Client** | **@supabase/supabase-js** | Official client running with elevated service-role privileges for administrative and webhook tasks. |
| **Drive Integration**| **googleapis (v181+)** | Google Drive API v3 client authenticating via Google Cloud Service Account. |
| **ZIP Packaging** | **archiver (v8+)** | High-speed streaming ZIP archive generator for bulk photo downloads without disk caching. |
| **Payments** | **razorpay (v2.9+)** | Payment gateway SDK for creating quotes and validating webhook signatures. |
| **Rate Limiting** | **express-rate-limit** | IP-based request throttling configured for proxy awareness (`trust proxy: 1`). |
| **Hosting** | **Render Web Service** | Managed deployment configured via root `render.yaml`. |

---

## 3. Machine Learning & Face Recognition

| Layer | Choice | Rationale |
|---|---|---|
| **Framework** | **FastAPI + Uvicorn** | High-performance asynchronous Python API server with native type validation. |
| **Model Pack** | **InsightFace (`buffalo_s`)**| State-of-the-art face detection and 512-dimensional embedding extraction. Outperforms legacy models in multi-face group shots and lighting variations. |
| **Inference Engine**| **ONNX Runtime (CPU)** | Fast, CPU-friendly inference without demanding expensive GPU resources. |
| **Computer Vision** | **OpenCV (headless)** | Image loading and pre-processing without GUI library overhead. |
| **Memory Tuning** | **Explicit GC & Batching** | Tailored to stay under 512MB RAM for economical deployment. |
| **Containerization**| **Docker / Python 3.10-slim**| Multi-stage container compatible with Hugging Face Spaces (port 7860) and Render. |

---

## 4. Database & Storage

| Layer | Choice | Rationale |
|---|---|---|
| **Database** | **Supabase PostgreSQL** | Scalable relational database with built-in connection pooling and real-time triggers. |
| **Vector Engine** | **pgvector** | PostgreSQL extension supporting 512-dimensional indexing and cosine similarity matching (`<=>`). |
| **Auth Provider** | **Supabase Auth** | Unified email/phone and password authentication with secure JWT issuance. |
| **Photo Storage** | **Google Drive** | Eliminates platform storage bills; photos live in host Google Drive folders. |
| **Profile Storage**| **Supabase Storage** | `face_profiles` bucket for reference selfies used to compute biometric embeddings. |

---

## 5. Deployment Overview

```
Frontend:     Vercel (React 19 / Vite SPA)
Backend:      Render (Node.js Web Service)
ML Worker:    Hugging Face Spaces / Render (Dockerized FastAPI, port 7860)
Database:     Supabase (PostgreSQL with pgvector)
Storage:      Google Drive (Photos) & Supabase Storage (Face Profiles)
Payments:     Razorpay (Payment Links & Webhooks)
```
