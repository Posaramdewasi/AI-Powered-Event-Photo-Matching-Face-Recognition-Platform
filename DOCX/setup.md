# Project Setup Guide

Step-by-step instructions for running the complete Selfound platform locally across the Frontend, Backend, and ML Worker.

---

## Prerequisites

Ensure you have the following installed locally:
- **Node.js** (v18 or higher)
- **Python** (v3.10 or higher)
- **Git**
- A **Supabase** cloud account
- A **Google Cloud Console** account with Google Drive API enabled
- (Optional) A **Razorpay** test account for webhook testing

---

## 1. Supabase Database Setup

1. Log in to [Supabase](https://supabase.com/) and create a new project.
2. Open the **SQL Editor** in your Supabase dashboard.
3. Paste and run the entire contents of `schema.sql` located in the root of the project.
4. Verify that tables (`users`, `events`, `event_photos`, `photo_face_embeddings`, `user_event_matches`, `organizer_requests`, `event_extension_requests`, etc.) are created successfully.
5. In **Storage**, create a bucket named `face_profiles`.

---

## 2. Google Cloud Service Account

Selfound uses a Google Cloud Service Account to read photos from linked Google Drive folders.

1. Go to the [Google Cloud Console](https://console.cloud.google.com/).
2. Enable the **Google Drive API**.
3. Navigate to **IAM & Admin > Service Accounts** and create a service account.
4. Generate a JSON key for the service account and download it.
5. Rename the downloaded file to `service-account.json`.
6. Place `service-account.json` in the root directory: `c:\Users\...\photo wala lala\service-account.json`.

---

## 3. Environment Variables Configuration

Create `.env` files in each service directory:

### Frontend (`frontend/.env`)
```env
VITE_SUPABASE_URL=https://[YOUR_PROJECT_REF].supabase.co
VITE_SUPABASE_ANON_KEY=[YOUR_SUPABASE_ANON_KEY]
VITE_API_URL=http://localhost:3000
```

### Backend (`backend/.env`)
```env
PORT=3000
SUPABASE_URL=https://[YOUR_PROJECT_REF].supabase.co
SUPABASE_SERVICE_ROLE_KEY=[YOUR_SUPABASE_SERVICE_ROLE_KEY]
ML_WORKER_URL=http://localhost:8000
FRONTEND_URL=http://localhost:5173
RAZORPAY_KEY_ID=[OPTIONAL_TEST_KEY_ID]
RAZORPAY_KEY_SECRET=[OPTIONAL_TEST_KEY_SECRET]
RAZORPAY_WEBHOOK_SECRET=[OPTIONAL_TEST_WEBHOOK_SECRET]
```

### ML Worker (`ml-worker/.env`)
```env
PORT=8000
SUPABASE_URL=https://[YOUR_PROJECT_REF].supabase.co
SUPABASE_SERVICE_ROLE_KEY=[YOUR_SUPABASE_SERVICE_ROLE_KEY]
```

---

## 4. Installing Dependencies

### Frontend
```bash
cd frontend
npm install
```

### Backend
```bash
cd backend
npm install
```

### ML Worker (Python Virtual Environment)
```bash
cd ml-worker
python -m venv venv

# Activate Virtualenv:
# On Windows:
venv\Scripts\activate
# On macOS/Linux:
source venv/bin/activate

# Install requirements
pip install -r requirements.txt
```

---

## 5. Running the Application

Open three separate terminal windows:

### Terminal 1: Backend API
```bash
cd backend
npm run dev
# Server running at http://localhost:3000
```

### Terminal 2: ML Worker
```bash
cd ml-worker
venv\Scripts\activate
uvicorn src.main:app --host 0.0.0.0 --port 8000 --reload
# Service running at http://localhost:8000
```

### Terminal 3: Frontend Web App
```bash
cd frontend
npm run dev
# Application running at http://localhost:5173
```

Open `http://localhost:5173` in your browser to access Selfound.
