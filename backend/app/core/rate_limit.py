"""Simple in-memory sliding-window rate limiter for AI endpoints."""

import time
from collections import defaultdict, deque
from threading import Lock

from fastapi import Depends, HTTPException, Request, status

from app.core.config import settings
from app.core.deps import get_current_user
from app.db.models.user import User


class SlidingWindowRateLimiter:
    """Thread-safe per-key sliding-window rate limiter (60-second window)."""

    def __init__(self, window_seconds: int = 60) -> None:
        self.window_seconds = window_seconds
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = Lock()

    def check(self, key: str, limit: int) -> None:
        """Raise HTTP 429 if the caller exceeds limit requests within the window."""
        if limit <= 0:
            return
        now = time.monotonic()
        cutoff = now - self.window_seconds
        with self._lock:
            bucket = self._hits[key]
            while bucket and bucket[0] <= cutoff:
                bucket.popleft()
            if len(bucket) >= limit:
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail="AI rate limit exceeded; please retry shortly",
                )
            bucket.append(now)

    def reset(self) -> None:
        """Clear recorded hits (useful in unit tests)."""
        with self._lock:
            self._hits.clear()


ai_rate_limiter = SlidingWindowRateLimiter(window_seconds=60)


def enforce_ai_rate_limit(
    request: Request,
    current_user: User = Depends(get_current_user),
) -> None:
    """FastAPI dependency limiting AI requests per authenticated user."""
    client_host = request.client.host if request.client else "unknown"
    key = f"{current_user.id}:{client_host}"
    ai_rate_limiter.check(key, settings.AI_RATE_LIMIT_PER_MINUTE)
