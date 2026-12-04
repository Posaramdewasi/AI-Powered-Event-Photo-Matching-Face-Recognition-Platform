import os
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
REPO_ROOT = BASE_DIR.parent

load_dotenv(BASE_DIR / ".env")

SUPABASE_URL: str = os.getenv("SUPABASE_URL", "").strip()
SUPABASE_SERVICE_ROLE_KEY: str = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "").strip()
ML_WORKER_SECRET: str = os.getenv("ML_WORKER_SECRET", "").strip()
GOOGLE_SERVICE_ACCOUNT_KEY: str = os.getenv("GOOGLE_SERVICE_ACCOUNT_KEY", "").strip()
FACE_MATCH_THRESHOLD: float = float(os.getenv("FACE_MATCH_THRESHOLD", "0.42"))
MAX_IMAGE_DIM: int = int(os.getenv("MAX_IMAGE_DIM", "1280"))
INSIGHTFACE_HOME: str = os.getenv(
    "INSIGHTFACE_HOME",
    str(BASE_DIR / ".insightface"),
)


def resolve_service_account_path() -> Path | None:
    """Locate service-account.json in ml-worker/ or repository root."""
    candidates = [
        BASE_DIR / "service-account.json",
        REPO_ROOT / "service-account.json",
    ]
    for path in candidates:
        if path.is_file():
            return path
    return None

