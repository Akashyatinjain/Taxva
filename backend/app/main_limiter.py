"""
Shared rate limiter instance and dependency helpers for TAXVA API endpoints.
"""

from collections import deque
import threading
import time
from fastapi import HTTPException, Request
from slowapi import Limiter
from slowapi.util import get_remote_address


def get_client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        first_ip = forwarded.split(",")[0].strip()
        if first_ip:
            return first_ip
    return get_remote_address(request)


# Rate limiter keyed by client IP address
limiter = Limiter(key_func=get_client_ip, default_limits=["60/minute"])

_dep_lock = threading.Lock()
_dep_buckets: dict[str, deque[float]] = {}
_last_prune_at: float | None = None
_PRUNE_INTERVAL_SECONDS = 300.0
_MAX_TRACKED_BUCKETS = 2000


def _prune_dep_buckets(now: float, cutoff: float) -> None:
    global _last_prune_at
    if (
        _last_prune_at is not None
        and (now - _last_prune_at) < _PRUNE_INTERVAL_SECONDS
        and len(_dep_buckets) <= _MAX_TRACKED_BUCKETS
    ):
        return
    stale_keys = []
    for key, bucket in _dep_buckets.items():
        while bucket and bucket[0] <= cutoff:
            bucket.popleft()
        if not bucket:
            stale_keys.append(key)
    for key in stale_keys:
        del _dep_buckets[key]
    _last_prune_at = now


def rate_limit_dep(max_calls: int, window_seconds: int = 60):
    """
    Signature-preserving dependency limiter usable via
    @router.post(..., dependencies=[Depends(rate_limit_dep(10, 60))])
    so Python unit tests invoking route coroutines directly keep working cleanly.
    """

    def _dependency(request: Request):
        if not limiter.enabled:
            return
        now = time.monotonic()
        client_key = f"{get_client_ip(request)}:{request.url.path}"
        with _dep_lock:
            cutoff = now - window_seconds
            _prune_dep_buckets(now, cutoff)
            q = _dep_buckets.setdefault(client_key, deque())
            while q and q[0] <= cutoff:
                q.popleft()
            if len(q) >= max_calls:
                raise HTTPException(
                    status_code=429,
                    detail="Rate limit exceeded. Please wait before trying again.",
                )
            q.append(now)

    return _dependency
