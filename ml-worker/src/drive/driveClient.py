import io
import json
import logging
from collections import deque
from google.oauth2 import service_account
from googleapiclient.discovery import build
from googleapiclient.http import MediaIoBaseDownload

from src.config import GOOGLE_SERVICE_ACCOUNT_KEY, resolve_service_account_path

logger = logging.getLogger("selfound.ml.drive")

DRIVE_SCOPES = ["https://www.googleapis.com/auth/drive.readonly"]
FOLDER_MIME_TYPE = "application/vnd.google-apps.folder"
SUPPORTED_IMAGE_MIMES = {
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/webp",
    "image/bmp",
}


def _load_credentials() -> service_account.Credentials:
    if GOOGLE_SERVICE_ACCOUNT_KEY:
        info = json.loads(GOOGLE_SERVICE_ACCOUNT_KEY)
        return service_account.Credentials.from_service_account_info(
            info, scopes=DRIVE_SCOPES
        )

    sa_path = resolve_service_account_path()
    if sa_path is not None:
        return service_account.Credentials.from_service_account_file(
            str(sa_path), scopes=DRIVE_SCOPES
        )

    raise RuntimeError(
        "Google Service Account credentials not found. "
        "Set GOOGLE_SERVICE_ACCOUNT_KEY or place service-account.json in repo root."
    )


def build_drive_service():
    """Build an authenticated Google Drive API v3 client."""
    creds = _load_credentials()
    return build("drive", "v3", credentials=creds, cache_discovery=False)


def list_folder_images(root_folder_id: str) -> list[dict]:
    """
    List all supported image files inside a Google Drive folder (recursively).
    Returns dicts containing id, name, mimeType, and thumbnailLink.
    """
    service = build_drive_service()
    images: list[dict] = []
    visited_folders: set[str] = set()
    queue: deque[str] = deque([root_folder_id])

    while queue:
        folder_id = queue.popleft()
        if folder_id in visited_folders:
            continue
        visited_folders.add(folder_id)

        page_token: str | None = None
        while True:
            response = (
                service.files()
                .list(
                    q=f"'{folder_id}' in parents and trashed = false",
                    fields="nextPageToken, files(id, name, mimeType, thumbnailLink, size)",
                    pageSize=200,
                    supportsAllDrives=True,
                    includeItemsFromAllDrives=True,
                    pageToken=page_token,
                )
                .execute()
            )

            for item in response.get("files", []):
                mime = (item.get("mimeType") or "").lower()
                if mime == FOLDER_MIME_TYPE:
                    queue.append(item["id"])
                elif mime in SUPPORTED_IMAGE_MIMES or mime.startswith("image/"):
                    images.append(
                        {
                            "id": item["id"],
                            "name": item.get("name") or f"{item['id']}.jpg",
                            "mimeType": item.get("mimeType") or "image/jpeg",
                            "thumbnailLink": item.get("thumbnailLink"),
                        }
                    )

            page_token = response.get("nextPageToken")
            if not page_token:
                break

    logger.info("Found %d image(s) in Drive folder %s", len(images), root_folder_id)
    return images


def download_file_bytes(file_id: str, service=None) -> bytes:
    """Download a Google Drive file into memory and immediately close the buffer."""
    drive_service = service or build_drive_service()
    request = drive_service.files().get_media(fileId=file_id, supportsAllDrives=True)
    buffer = io.BytesIO()
    try:
        downloader = MediaIoBaseDownload(buffer, request, chunksize=1024 * 1024)
        done = False
        while not done:
            _, done = downloader.next_chunk()
        return buffer.getvalue()
    finally:
        buffer.close()

