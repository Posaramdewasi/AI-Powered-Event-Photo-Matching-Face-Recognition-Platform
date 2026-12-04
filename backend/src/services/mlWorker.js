import { config } from "../config.js";

function buildHeaders() {
  const headers = { "Content-Type": "application/json" };
  if (config.mlWorkerSecret) {
    headers["x-ml-secret"] = config.mlWorkerSecret;
  }
  return headers;
}

/**
 * Trigger face embedding extraction for a user's reference selfie.
 */
export async function triggerProcessProfile({
  userId,
  storagePath = null,
  imageUrl = null,
  background = true,
}) {
  const response = await fetch(`${config.mlWorkerUrl}/process-profile`, {
    method: "POST",
    headers: buildHeaders(),
    body: JSON.stringify({
      user_id: userId,
      storage_path: storagePath,
      image_url: imageUrl,
      background,
    }),
    signal: AbortSignal.timeout(15000),
  });

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw new Error(`ML Worker /process-profile failed (${response.status}): ${body}`);
  }

  return response.json();
}

/**
 * Trigger asynchronous Google Drive scanning & face indexing for an event.
 */
export async function triggerSyncEvent({ eventId, driveFolderId, forceResync = false }) {
  const response = await fetch(`${config.mlWorkerUrl}/sync-event`, {
    method: "POST",
    headers: buildHeaders(),
    body: JSON.stringify({
      event_id: eventId,
      drive_folder_id: driveFolderId,
      force_resync: forceResync,
    }),
    signal: AbortSignal.timeout(15000),
  });

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw new Error(`ML Worker /sync-event failed (${response.status}): ${body}`);
  }

  return response.json();
}

