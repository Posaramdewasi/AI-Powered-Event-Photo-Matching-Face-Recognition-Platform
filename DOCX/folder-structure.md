# Selfound — Folder Structure

The repository follows a clean monorepo architecture divided into three standalone services (`frontend`, `backend`, `ml-worker`) alongside database migrations and deployment configuration.

---

## 1. Repository Root

```
photo wala lala/
├── .vscode/                     # Editor workspace configuration
├── backend/                     # Node.js / Express 5 REST API service
├── DOCX/                        # Central system specifications and documentation
├── frontend/                    # React 19 / Vite single-page application
├── ml-worker/                   # Python 3.10+ / FastAPI face recognition worker
├── ref/                         # Reference assets and UI mockups
├── supabase/                    # Supabase database configuration & migrations
│   └── migrations/              # SQL migration scripts
├── .gitignore                   # Git ignore rules
├── README.md                    # Project overview & local setup guide
├── render.yaml                  # Render blueprint for backend and ML worker
├── schema.sql                   # Full consolidated PostgreSQL database schema
└── service-account.json         # Google Cloud Service Account credentials (git-ignored)
```

---

## 2. Frontend (`frontend/`)

```
frontend/
├── public/                      # Static public assets (images, icons)
│   └── images/                  # Reference sample selfies (glasses / no glasses)
├── src/
│   ├── assets/                  # Hero illustrations, logos, SVGs
│   ├── components/
│   │   ├── auth/                # Authentication components
│   │   │   ├── PhotoUpload.jsx  # Face reference photo uploader with preview & guidelines
│   │   │   └── TermsModal.jsx   # Exhaustive Biometrics & Terms of Service consent modal
│   │   ├── superadmin/          # Super Admin components
│   │   │   └── OrganizerDetailsModal.jsx # Organizer inspection & subscription adjustment modal
│   │   └── ui/                  # Reusable presentation components
│   │       ├── ImageBackground.jsx # Ambient background image wrapper
│   │       └── Navbar.jsx       # Global responsive header navigation
│   ├── context/
│   │   └── AuthContext.jsx      # Global authentication state, session & role provider
│   ├── lib/
│   │   └── supabaseClient.js    # Client-side Supabase client initialization
│   ├── routes/
│   │   ├── organizer/           # Organizer route views
│   │   │   ├── EventDetails.jsx # Event metrics, invite code sharing & extension trigger
│   │   │   └── OrganizerDashboard.jsx # Events management & End-Users Data tabs
│   │   ├── protected/           # Authenticated user views
│   │   │   ├── HomePage.jsx     # Logged-in landing / quick event join
│   │   │   └── ProfilePage.jsx  # User profile & reference selfie update
│   │   ├── public/              # Unauthenticated public views
│   │   │   ├── EventGalleryPage.jsx # Matched photos gallery, likes & ZIP download
│   │   │   ├── JoinEventPage.jsx    # Event code entry and confirmation
│   │   │   ├── LoginPage.jsx        # Unified email/phone login
│   │   │   ├── RequestAccessPage.jsx# Organizer access application form
│   │   │   └── SignupPage.jsx       # Attendee registration with face photo upload
│   │   └── superadmin/          # Super Admin route views
│   │       └── SuperAdminDashboard.jsx # Organizers, Events, Extensions & Quotes tabs
│   ├── services/                # API client services (Axios wrappers)
│   │   ├── adminService.js      # Super Admin API requests
│   │   ├── authService.js       # Auth & face profile status requests
│   │   ├── eventService.js      # Events, photos, likes, and ZIP download requests
│   │   └── userService.js       # User profile and attendee data requests
│   ├── utils/
│   │   └── roleGuards.jsx       # Route protection guards (RoleGuard, SuperAdminGuard)
│   ├── App.css                  # Global layout styles
│   ├── App.jsx                  # Main route configuration & providers
│   ├── index.css                # Tailwind CSS imports & theme directives
│   └── main.jsx                 # Application entry point
├── package.json                 # Frontend dependencies & scripts
├── tailwind.config.js           # Tailwind color palette & font configuration
├── vercel.json                  # Vercel deployment & SPA routing rewrites
└── vite.config.js               # Vite bundler configuration
```

---

## 3. Backend (`backend/`)

```
backend/
├── src/
│   ├── middleware/
│   │   ├── auth.js              # JWT validation & role-checking middleware
│   │   └── errorHandler.js      # Global error handling middleware
│   ├── routes/
│   │   ├── auth.js              # /auth - Registration, face profile status
│   │   ├── events.js            # /events - Event creation, gallery, ZIP download, likes
│   │   ├── organizer.js         # /organizer - Access requests, End-Users Data, renewals
│   │   ├── superadmin.js        # /super-admin - Organizers, extensions, quotes, users
│   │   ├── users.js             # /users - Profile retrieval & update
│   │   └── webhooks.js          # /webhooks - Razorpay payment webhook handling
│   ├── services/
│   │   ├── drive.js             # Google Drive API v3 client (via Service Account)
│   │   ├── razorpayClient.js    # Razorpay SDK initialization & quote link creation
│   │   └── supabase.js          # Elevated Supabase client (service-role)
│   └── index.js                 # Express server bootstrap & hourly expiration cron
├── package.json                 # Backend dependencies & scripts
└── .env                         # Backend environment variables (git-ignored)
```

---

## 4. ML Worker (`ml-worker/`)

```
ml-worker/
├── src/
│   ├── api/
│   │   ├── process_profile.py   # Endpoint extracting 512d embedding from user selfie
│   │   └── sync_event.py        # Endpoint scanning Drive folder & running face matching
│   ├── db/
│   │   └── supabaseClient.py    # Python Supabase client initialization
│   ├── drive/
│   │   └── driveClient.py       # Python Google Drive file downloader
│   ├── face/
│   │   └── extractor.py         # InsightFace Buffalo_S inference & memory optimization
│   └── main.py                  # FastAPI application entry point
├── Dockerfile                   # Python 3.10-slim container for Hugging Face / Render
├── requirements.txt             # Python dependencies (insightface, onnxruntime, etc.)
└── .env                         # ML Worker environment variables (git-ignored)
```

---

## 5. Supabase Database (`supabase/`)

```
supabase/
└── migrations/
    ├── 20260917083837_enable_pg_cron.sql
    ├── 20260917084149_initial_schema.sql
    ├── 20260917090651_add_user_trigger.sql
    ├── 20260917095901_add_storage_bucket.sql
    ├── 20260919002330_add_admin_invites.sql
    ├── 20260919172600_add_super_admin_and_analytics.sql
    ├── 20260920183000_addendum_01_02.sql
    ├── 20260922155400_add_event_extension_requests.sql
    └── 20260923000000_remove_photographer_logic.sql
```
