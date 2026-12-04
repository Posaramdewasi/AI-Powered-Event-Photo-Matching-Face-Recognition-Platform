from functools import lru_cache
from supabase import Client, create_client
from src.config import SUPABASE_SERVICE_ROLE_KEY, SUPABASE_URL


@lru_cache(maxsize=1)
def get_supabase_client() -> Client:
    """Return a cached Supabase client authenticated with the service role key."""
    if not SUPABASE_URL or not SUPABASE_SERVICE_ROLE_KEY:
        raise RuntimeError(
            "SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in ml-worker environment."
        )
    return create_client(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)


def format_pgvector(embedding: list[float]) -> str:
    """Format a 512-dimensional float list as a pgvector literal string."""
    return "[" + ",".join(f"{val:.6f}" for val in embedding) + "]"

