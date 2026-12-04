# Selfound — Coding Standards

Every developer on the team adheres to these conventions to ensure consistent, maintainable, and readable code across all services.

---

## 1. Frontend Conventions (React 19 & Tailwind CSS)

### 1.1 Component Organization & Structure
Every component follows a consistent internal order:
1. External package imports (React, Framer Motion, Lucide icons).
2. Internal service, context, and utility imports.
3. Component definition with explicit props destructuring.
4. Hooks: Contexts, state (`useState`), and effects (`useEffect`).
5. Event handlers and helper functions.
6. Return statement (JSX).

### 1.2 Separation of Concerns
- **No Direct API Calls in Components:** Components must never call `axios` or `fetch` directly. All API communication routes through dedicated services (`adminService.js`, `eventService.js`, `authService.js`, `userService.js`).
- **No Direct Supabase Mutation in Complex Views:** Use the backend REST API for operations that require validation, quota checks, or side effects. Direct Supabase reads are permitted only when protected by RLS.

### 1.3 Tailwind Class Ordering
Follow a logical progression:
`Layout (flex, grid) → Sizing (w-, h-) → Spacing (p-, m-) → Typography (text-, font-) → Colors & Backgrounds (bg-, text-) → Borders (border-, rounded-) → Interactive & Transitions (hover:, transition-)`.

---

## 2. Backend Conventions (Node.js & Express 5)

### 2.1 Route & Controller Structure
- Routes files in `backend/src/routes/` define endpoints, validate request parameters, and delegate execution to service modules or Supabase queries.
- Every route handler is wrapped in `try/catch` and passes unexpected exceptions to `next(err)` to trigger the centralized `errorHandler` middleware.

### 2.2 Streaming & Large Data Handling
- **Memory Safety:** Never buffer full-resolution images or large ZIP files in memory or local disk.
- **Piped Streams:** Google Drive photo proxies and bulk downloads pipe streams directly to the Express `res` object using `archiver` v8:
  ```javascript
  const archive = archiver('zip', { zlib: { level: 6 } });
  archive.pipe(res);
  // append photo streams
  await archive.finalize();
  ```

### 2.3 Webhook Verification
- Webhooks must preserve and verify the raw body buffer (`req.rawBody`) against HMAC signatures before parsing or processing payloads.

---

## 3. ML Worker Conventions (Python & FastAPI)

### 3.1 Memory Management (<512MB RAM Target)
- The ML Worker runs in constrained environments. Always release memory aggressively:
  ```python
  import gc
  # After batch processing images:
  del image_data
  gc.collect()
  ```
- Use CPU-optimized ONNX Runtime inference without initializing unnecessary CUDA or GPU runtimes.

### 3.2 Idempotency
- Before indexing a Google Drive file, check if `drive_file_id` already exists in `event_photos`. Skip re-processing existing photos on sync retries.

---

## 4. Error Handling Philosophy

- Return meaningful, structured error envelopes:
  ```json
  {
    "success": false,
    "error": {
      "code": "SUBSCRIPTION_LIMIT_REACHED",
      "message": "You have reached your event limit. Please request a top-up.",
      "details": null
    }
  }
  ```
- Never leak database stack traces or private service account paths in client-facing responses.
