import gc
import logging
from datetime import datetime, timezone
from typing import Optional

import httpx
from fastapi import APIRouter, BackgroundTasks, HTTPException
from pydantic import BaseModel, Field

from src.config import FACE_MATCH_THRESHOLD
from src.db.supabaseClient import format_pgvector, get_supabase_client
from src.face.extractor import extract_primary_face

logger = logging.getLogger("selfound.ml.process_profile")
router = APIRouter()


class ProcessProfileRequest(BaseModel):
    user_id: str = Field(..., min_length=1)
    image_url: Optional[str] = None
    storage_path: Optional[str] = None
    background: bool = False


def _fetch_reference_image(req: ProcessProfileRequest) -> bytes:
    """Download reference selfie either from private Supabase Storage or via HTTP URL."""
    if req.storage_path:
        supabase = get_supabase_client()
        data = supabase.storage.from_("face_profiles").download(req.storage_path)
        if not data:
            raise ValueError("EMPTY_STORAGE_OBJECT")
        return data

    if req.image_url:
        with httpx.Client(timeout=20.0, follow_redirects=True) as client:
            resp = client.get(req.image_url)
            resp.raise_for_status()
            return resp.content

    raise ValueError("MISSING_IMAGE_SOURCE")


def _process_user_profile_sync(req: ProcessProfileRequest) -> dict:
    """Extract 512d embedding, update user profile, and match any already-joined events."""
    supabase = get_supabase_client()

    supabase.table("users").update({"face_profile_status": "processing"}).eq(
        "id", req.user_id
    ).execute()

    image_bytes: bytes | None = None
    try:
        image_bytes = _fetch_reference_image(req)
        embedding = extract_primary_face(image_bytes)
        processed_at = datetime.now(timezone.utc).isoformat()

        supabase.table("users").update(
            {
                "face_profile_embedding": format_pgvector(embedding),
                "face_profile_status": "ready",
                "face_profile_processed_at": processed_at,
            }
        ).eq("id", req.user_id).execute()

        # Re-run matching for any events this user has already joined
        joins_resp = (
            supabase.table("event_user_joins")
            .select("event_id")
            .eq("user_id", req.user_id)
            .execute()
        )
        matched_events = 0
        for row in joins_resp.data or []:
            supabase.rpc(
                "match_user_to_event_photos",
                {
                    "p_user_id": req.user_id,
                    "p_event_id": row["event_id"],
                    "p_threshold": FACE_MATCH_THRESHOLD,
                },
            ).execute()
            matched_events += 1

        logger.info(
            "Processed face profile for user %s (matched %d joined event(s)).",
            req.user_id,
            matched_events,
        )
        return {
            "user_id": req.user_id,
            "status": "ready",
            "processed_at": processed_at,
        }
    except Exception as exc:
        logger.warning("Face profile processing failed for user %s: %s", req.user_id, exc)
        supabase.table("users").update({"face_profile_status": "failed"}).eq(
            "id", req.user_id
        ).execute()
        raise
    finally:
        if image_bytes is not None:
            del image_bytes
        gc.collect()


@router.post("/process-profile")
def process_profile(req: ProcessProfileRequest, background_tasks: BackgroundTasks):
    """Extract a 512d face embedding from an attendee's reference selfie."""
    if not req.storage_path and not req.image_url:
        raise HTTPException(
            status_code=400,
            detail={
                "code": "MISSING_IMAGE_SOURCE",
                "message": "Either image_url or storage_path is required.",
            },
        )

    if req.background:
        background_tasks.add_task(_safe_background_profile, req)
        return {
            "success": True,
            "data": {"user_id": req.user_id, "status": "processing"},
        }

    try:
        result = _process_user_profile_sync(req)
        return {"success": True, "data": result}
    except ValueError as exc:
        raise HTTPException(
            status_code=422,
            detail={"code": str(exc), "message": f"Face extraction failed: {exc}"},
        ) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail={
                "code": "PROFILE_PROCESSING_ERROR",
                "message": "Unable to process reference selfie.",
            },
        ) from exc


def _safe_background_profile(req: ProcessProfileRequest) -> None:
    try:
        _process_user_profile_sync(req)
    except Exception:
        # Status already persisted as 'failed' inside _process_user_profile_sync
        pass

