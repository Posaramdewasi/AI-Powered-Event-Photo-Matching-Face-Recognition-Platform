import { google } from "googleapis";
import { config, resolveServiceAccountPath } from "../config.js";

const DRIVE_SCOPES = ["https://www.googleapis.com/auth/drive.readonly"];
let _driveClient = null;

function loadCredentials() {
  if (config.googleServiceAccountKey) {
    return JSON.parse(config.googleServiceAccountKey);
  }
  const saPath = resolveServiceAccountPath();
  if (saPath) {
    return { keyFile: saPath };
  }
  throw new Error(
    "Google Cloud Service Account credentials missing. Provide GOOGLE_SERVICE_ACCOUNT_KEY or service-account.json."
  );
}

export function getDriveClient() {
  if (_driveClient) return _driveClient;

  const creds = loadCredentials();
  const auth = creds.keyFile
    ? new google.auth.GoogleAuth({ keyFile: creds.keyFile, scopes: DRIVE_SCOPES })
    : new google.auth.GoogleAuth({ credentials: creds, scopes: DRIVE_SCOPES });

  _driveClient = google.drive({ version: "v3", auth });
  return _driveClient;
}

/**
 * Extract a Google Drive folder ID from a Drive folder URL or raw ID.
 */
export function extractDriveFolderId(input) {
  if (!input || typeof input !== "string") return null;
  const trimmed = input.trim();

  // Direct folder ID
  if (/^[a-zA-Z0-9_-]{10,64}$/.test(trimmed)) {
    return trimmed;
  }

  // Standard URLs: /folders/<id> or ?id=<id>
  const folderMatch = trimmed.match(/\/folders\/([a-zA-Z0-9_-]{10,64})/);
  if (folderMatch?.[1]) return folderMatch[1];

  const queryMatch = trimmed.match(/[?&]id=([a-zA-Z0-9_-]{10,64})/);
  if (queryMatch?.[1]) return queryMatch[1];

  return null;
}

/**
 * Verify that the configured Service Account can read the Drive folder.
 */
export async function verifyDriveFolderAccess(folderId) {
  const drive = getDriveClient();
  const response = await drive.files.get({
    fileId: folderId,
    fields: "id, name, mimeType, trashed",
    supportsAllDrives: true,
  });

  const file = response.data;
  if (!file || file.trashed) {
    throw new Error("DRIVE_FOLDER_NOT_FOUND");
  }
  if (file.mimeType !== "application/vnd.google-apps.folder") {
    throw new Error("DRIVE_URL_NOT_A_FOLDER");
  }
  return file;
}

/**
 * Fetch metadata and a readable binary stream for a Drive file.
 */
export async function getDriveFileStream(driveFileId) {
  const drive = getDriveClient();

  const metaResp = await drive.files.get({
    fileId: driveFileId,
    fields: "id, name, mimeType, size",
    supportsAllDrives: true,
  });

  const mediaResp = await drive.files.get(
    {
      fileId: driveFileId,
      alt: "media",
      supportsAllDrives: true,
    },
    { responseType: "stream" }
  );

  return {
    meta: metaResp.data,
    stream: mediaResp.data,
  };
}

