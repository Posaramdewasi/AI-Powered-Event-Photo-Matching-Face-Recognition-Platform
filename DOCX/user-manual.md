# Selfound (InstantPic) User Manual

Welcome to **Selfound**, the AI-powered event photography platform that instantly delivers photos to guests using facial recognition.

The application serves three distinct roles: **Super Admins**, **Organizers**, and **Guests (Users)**.

---

## The Organizer Flow

As an Organizer (event host, wedding planner, studio manager, or agency), you create events and distribute photos without sorting through thousands of images manually.

### 1. Account Access & Quotas
- If you do not have an organizer account, click **"Request Access"** on the landing page and submit your details.
- The Selfound administration team will review your request and send a quote along with a secure payment link.
- Once completed, your account is provisioned with an **Event Cap** (total events permitted) and a **Subscription Expiry Date**.
- You can check your remaining event quota directly on your **Organizer Dashboard**.

### 2. Organizing Photos in Google Drive
- Before creating an event, place your high-resolution photos into a standard **Google Drive folder**.
- Ensure the folder is shared with the Selfound Service Account email, or set to **"Anyone with the link can view"**.

### 3. Creating an Event
1. Log into your account and open the **Organizer Dashboard**.
2. Click **"+ Create Event"**.
3. Enter the **Event Name**, an optional description, paste the public **Google Drive folder URL**, and specify the event active duration.
4. Click **Create**. The backend automatically validates your subscription cap, verifies Drive folder accessibility, and triggers background AI indexing.

### 4. Background Processing
- As soon as the event is created, the background ML Worker indexes the Google Drive folder.
- It scans each photo, locates faces, and generates mathematical vector embeddings.
- Status updates from `processing` to `active` when indexing completes.

### 5. Sharing with Guests
- On your Event Details page, locate your 6-character **Invite Code** (e.g. `ABC123`) or click **Copy Invite Link**.
- Distribute this code or link to attendees via printouts, display screens, WhatsApp, or email.

### 6. End-Users Data Tab
- Switch to the **End-Users Data** tab on your dashboard.
- View a consolidated directory of every attendee who joined your events: their name, email, phone number, joined date, and the number of photos matched.
- Use this data to track attendee engagement and export attendee lists.

### 7. Requesting Event Extensions
- If an event is nearing expiration or has expired and your guests need more time to download their photos, open the event and click **"Request Extension"**.
- Specify the number of additional days needed. Your request is routed directly to the Super Admin queue for instant review.

---

## The Guest (User / Attendee) Flow

As a guest, your goal is to find every photo you appear in across events without scrolling through hundreds of photos of strangers.

### 1. Creating Your Account & Face Profile
1. Go to the website and click **Sign Up**.
2. Fill in your Name, Phone Number, Email, and Password.
3. Read and agree to the biometric data consent on the **Terms & Conditions** modal.
4. **Upload Your Reference Photo:**
   - Upload 1 or 2 clear, front-facing reference selfies (good lighting, no sunglasses, neutral expression).
5. Click **Create Account**. The AI immediately computes your unique 512-dimensional facial embedding.

### 2. Joining an Event
1. Click **"Join Event"** on the homepage or navigation bar.
2. Enter the 6-character **Invite Code** provided by your organizer and click **Join**.
3. (If you received a direct link or scanned a QR code, you will land directly on the join confirmation page).

### 3. Browsing Your Personal Gallery
1. Upon joining, Selfound's vector engine compares your face profile against every face identified in the event.
2. Your **Personal Gallery** immediately displays all photos containing your face.
3. Photos stream in high resolution directly from Google Drive.

### 4. Liking & Downloading Photos
- **Like / Favorite:** Click the heart icon on any photo to add it to your favorites list.
- **Single Download:** Click the download icon on any individual photo to save the full-resolution file.
- **Fast ZIP Download:** Click **"Download All as ZIP"** at the top of your gallery. The backend packages all your matched photos on-the-fly into a clean ZIP archive named `selfound_N.ext`.

---

## The Super Admin Flow

Platform administrators use the **Super Admin Dashboard** to oversee all platform operations:

### 1. Organizer Management & Quotes
- Under the **Quotes / Requests** tab, view incoming organizer access applications.
- Enter a customized quote amount and generate a secure payment link, or reject the request with feedback.
- Under the **Organizers** tab, manually provision new organizers or adjust existing subscriptions (`event_cap`, `subscription_expires_at`, `subscription_status`).

### 2. Extension Requests Queue
- Open the **Extension Requests** tab to review pending requests submitted by organizers.
- Inspect the event name, organizer details, and requested extra days.
- Click **Approve** to instantly extend the event's expiration date, or **Reject** to dismiss the request.

### 3. Platform Health & Events Oversight
- View all events platform-wide under the **Events** tab, monitor processing status, retry failed folder syncs, and audit user accounts.
