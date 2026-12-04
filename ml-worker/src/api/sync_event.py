import gc
import logging
import threading
from fastapi import APIRouter, BackgroundTasks, HTTPException
from pydantic import BaseModel, Field

from src.config import FACE_MATCH_THRESHOLD
from src.db.supabaseClient import format_pgvector, get_supabase_client
from src.drive.driveClient import build_drive_service, download_file_bytes, list_folder_images
from src.face.extractor import extract_all_faces

logger = logging.getLogger("selfound.ml.sync_event")
router = APIRouter()

# Serialize heavy Drive sync jobs on <512MB RAM instances to prevent OOM
_sync_semaphore = threading.Semaphore(1)

BATCH_SIZE = 5


class SyncEventRequest(BaseModel):
    event_id: str = Field(..., min_length=1)
    drive_folder_id: str = Field(..., min_length=1)
    force_resync: bool = False


def _run_sync_event(event_id: str, drive_folder_id: str, force_resync: bool = False) -> None:
    """Download Drive folder images, extract faces, persist embeddings, and match attendees."""
    supabase = get_supabase_client()

    with _sync_semaphore:
        logger.info("Starting Drive sync for event %s (folder=%s)", event_id, drive_folder_id)
        try:
            supabase.table("events").update(
                {"status": "processing", "sync_error": None}
            ).eq("id", event_id).execute()

            drive_files = list_folder_images(drive_folder_id)

            existing_resp = (
                supabase.table("event_photos")
                .select("id, drive_file_id")
                .eq("event_id", event_id)
                .execute()
            )
            existing_map = {
                row["drive_file_id"]: row["id"] for row in (existing_resp.data or [])
            }

            drive_service = build_drive_service()
            processed_new = 0

            for start in range(0, len(drive_files), BATCH_SIZE):
                batch = drive_files[start : start + BATCH_SIZE]
                for file_meta in batch:
                    drive_file_id = file_meta["id"]
                    if drive_file_id in existing_map and not force_resync:
                        continue

                    image_bytes: bytes | None = None
                    try:
                        image_bytes = download_file_bytes(drive_file_id, service=drive_service)
                        faces = extract_all_faces(image_bytes)

                        photo_resp = (
                            supabase.table("event_photos")
                            .upsert(
                                {
                                    "event_id": event_id,
                                    "drive_file_id": drive_file_id,
                                    "file_name": file_meta.get("name"),
                                    "thumbnail_url": file_meta.get("thumbnailLink"),
                                    "mime_type": file_meta.get("mimeType") or "image/jpeg",
                                },
                                on_conflict="event_id,drive_file_id",
                            )
                            .execute()
                        )
                        if not photo_resp.data:
                            continue

                        event_photo_id = photo_resp.data[0]["id"]

                        if force_resync:
                            supabase.table("photo_face_embeddings").delete().eq(
                                "event_photo_id", event_photo_id
                            ).execute()

                        if faces:
                            rows = [
                                {
                                    "event_photo_id": event_photo_id,
                                    "event_id": event_id,
                                    "embedding": format_pgvector(face["embedding"]),
                                    "bounding_box": face["bounding_box"],
                                    "detection_score": face["detection_score"],
                                }
                                for face in faces
                            ]
                            supabase.table("photo_face_embeddings").insert(rows).execute()

                        processed_new += 1
                    except Exception as file_exc:
                        logger.warning(
                            "Skipping photo %s in event %s due to error: %s",
                            drive_file_id,
                            event_id,
                            file_exc,
                        )
                    finally:
                        if image_bytes is not None:
                            del image_bytes
                        gc.collect()

                gc.collect()

            # Refresh accurate total indexed photo count
            count_resp = (
                supabase.table("event_photos")
                .select("id", count="exact")
                .eq("event_id", event_id)
                .execute()
            )
            total_photos = count_resp.count if count_resp.count is not None else len(drive_files)

            supabase.table("events").update(
                {
                    "status": "active",
                    "photo_count": total_photos,
                    "sync_error": None,
                }
            ).eq("id", event_id).execute()

            # Run cosine-similarity matching for all attendees who already joined
            supabase.rpc(
                "match_event_for_all_joined_users",
                {
                    "p_event_id": event_id,
                    "p_threshold": FACE_MATCH_THRESHOLD,
                },
            ).execute()

            logger.info(
                "Completed Drive sync for event %s: %d total photos (%d newly indexed).",
                event_id,
                total_photos,
                processed_new,
            )
        except Exception as exc:
            logger.exception("Fatal error syncing event %s: %s", event_id, exc)
            supabase.table("events").update(
                {
                    "status": "failed",
                    "sync_error": str(exc)[:500],
                }
            ).eq("id", event_id).execute()
        finally:
            gc.collect()


@router.post("/sync-event", status_code=202)
def sync_event(req: SyncEventRequest, background_tasks: BackgroundTasks):
    """Queue asynchronous Google Drive scanning and face embedding indexing for an event."""
    supabase = get_supabase_client()
    event_check = (
        supabase.table("events")
        .select("id")
        .eq("id", req.event_id)
        .limit(1)
        .execute()
    )
    if not event_check.data:
        raise HTTPException(
            status_code=404,
            detail={"code": "EVENT_NOT_FOUND", "message": "Event not found."},
        )

    background_tasks.add_task(
        _run_sync_event, req.event_id, req.drive_folder_id, req.force_resync
    )
    return {
        "success": True,
        "data": {
            "event_id": req.event_id,
            "drive_folder_id": req.drive_folder_id,
            "status": "processing",
        },
    }

