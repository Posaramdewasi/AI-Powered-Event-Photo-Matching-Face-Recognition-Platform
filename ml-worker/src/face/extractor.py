import gc
import logging
import os
import threading
from pathlib import Path
import cv2
import numpy as np

from src.config import INSIGHTFACE_HOME, MAX_IMAGE_DIM

logger = logging.getLogger("selfound.ml.face")

_model_lock = threading.Lock()
_face_app = None


def get_face_analyzer():
    """
    Lazily initialize and cache the InsightFace buffalo_s analyzer on CPU.
    Restricts loaded modules to detection + recognition when supported to save RAM.
    """
    global _face_app
    if _face_app is not None:
        return _face_app

    with _model_lock:
        if _face_app is not None:
            return _face_app

        Path(INSIGHTFACE_HOME).mkdir(parents=True, exist_ok=True)
        os.environ.setdefault("INSIGHTFACE_HOME", INSIGHTFACE_HOME)

        from insightface.app import FaceAnalysis

        try:
            app = FaceAnalysis(
                name="buffalo_s",
                root=INSIGHTFACE_HOME,
                providers=["CPUExecutionProvider"],
                allowed_modules=["detection", "recognition"],
            )
        except TypeError:
            app = FaceAnalysis(
                name="buffalo_s",
                root=INSIGHTFACE_HOME,
                providers=["CPUExecutionProvider"],
            )

        app.prepare(ctx_id=-1, det_size=(640, 640))
        _face_app = app
        logger.info("InsightFace buffalo_s initialized (CPUExecutionProvider).")
        return _face_app


def _decode_and_resize(image_bytes: bytes) -> tuple[np.ndarray, float]:
    """Decode raw image bytes into BGR array and downscale large DSLR photos."""
    arr = np.frombuffer(image_bytes, dtype=np.uint8)
    img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    del arr

    if img is None or img.size == 0:
        raise ValueError("INVALID_IMAGE_BYTES")

    height, width = img.shape[:2]
    longest = max(height, width)
    scale = 1.0
    if longest > MAX_IMAGE_DIM:
        scale = MAX_IMAGE_DIM / float(longest)
        new_w = max(1, int(round(width * scale)))
        new_h = max(1, int(round(height * scale)))
        resized = cv2.resize(img, (new_w, new_h), interpolation=cv2.INTER_AREA)
        del img
        img = resized

    return img, scale


def _normalize_embedding(face) -> list[float]:
    """Return an L2-normalized 512d vector from an InsightFace face object."""
    vec = getattr(face, "normed_embedding", None)
    if vec is None:
        raw = np.asarray(face.embedding, dtype=np.float32)
        norm = float(np.linalg.norm(raw))
        vec = raw / norm if norm > 0 else raw
    else:
        vec = np.asarray(vec, dtype=np.float32)
    return vec.tolist()


def extract_primary_face(image_bytes: bytes) -> list[float]:
    """
    Detect faces in a reference selfie and return the 512d embedding
    of the most prominent (largest bounding box * score) face.
    """
    img = None
    faces = None
    try:
        img, _ = _decode_and_resize(image_bytes)
        analyzer = get_face_analyzer()
        faces = analyzer.get(img)
        if not faces:
            raise ValueError("NO_FACE_DETECTED")

        def _face_rank(f) -> float:
            bbox = f.bbox
            area = max(0.0, float(bbox[2] - bbox[0])) * max(0.0, float(bbox[3] - bbox[1]))
            score = float(getattr(f, "det_score", 1.0) or 1.0)
            return area * score

        best_face = max(faces, key=_face_rank)
        return _normalize_embedding(best_face)
    finally:
        if faces is not None:
            del faces
        if img is not None:
            del img
        gc.collect()


def extract_all_faces(image_bytes: bytes) -> list[dict]:
    """
    Extract 512d embeddings, bounding boxes, and confidence scores
    for every face detected in an event photo.
    """
    img = None
    faces = None
    try:
        img, scale = _decode_and_resize(image_bytes)
        analyzer = get_face_analyzer()
        faces = analyzer.get(img)
        if not faces:
            return []

        inv_scale = (1.0 / scale) if scale > 0 else 1.0
        results: list[dict] = []
        for face in faces:
            x1, y1, x2, y2 = [float(v) * inv_scale for v in face.bbox]
            results.append(
                {
                    "embedding": _normalize_embedding(face),
                    "bounding_box": {
                        "x": int(round(x1)),
                        "y": int(round(y1)),
                        "width": max(0, int(round(x2 - x1))),
                        "height": max(0, int(round(y2 - y1))),
                    },
                    "detection_score": float(getattr(face, "det_score", 0.0) or 0.0),
                }
            )
        return results
    finally:
        if faces is not None:
            del faces
        if img is not None:
            del img
        gc.collect()

