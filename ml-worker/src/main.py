import hmac
import logging
from fastapi import Depends, FastAPI, Header, HTTPException

from src.api.process_profile import router as process_profile_router
from src.api.sync_event import router as sync_event_router
from src.config import ML_WORKER_SECRET

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)


def verify_internal_secret(x_ml_secret: str | None = Header(default=None)) -> None:
    """Protect internal ML routes with shared secret when ML_WORKER_SECRET is configured."""
    if not ML_WORKER_SECRET:
        return
    if not x_ml_secret or not hmac.compare_digest(x_ml_secret, ML_WORKER_SECRET):
        raise HTTPException(
            status_code=401,
            detail={"code": "UNAUTHORIZED_WORKER", "message": "Invalid worker secret."},
        )


app = FastAPI(
    title="AI-Powered Event Photo Matching & Face Recognition Platform — ML Face Worker",
    version="1.0.0",
    description="Memory-optimized InsightFace (buffalo_s) face detection & 512d embedding service.",
)


@app.get("/health")
def health_check():
    """Container and load-balancer health check."""
    return {"status": "ok", "service": "selfound-ml-worker"}


app.include_router(
    process_profile_router,
    dependencies=[Depends(verify_internal_secret)],
)
app.include_router(
    sync_event_router,
    dependencies=[Depends(verify_internal_secret)],
)

