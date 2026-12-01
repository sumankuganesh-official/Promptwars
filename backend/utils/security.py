from __future__ import annotations

from collections import defaultdict, deque
import threading
import time
from typing import Deque, Dict, Iterable

from fastapi import Request
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware


class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    """Attach baseline HTTP security headers to every API response."""

    async def dispatch(self, request: Request, call_next):
        response = await call_next(request)
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        response.headers.setdefault(
            "Permissions-Policy",
            "camera=(), microphone=(), geolocation=()",
        )
        return response


class SlidingWindowRateLimiter:
    """Thread-safe in-memory per-IP sliding-window rate limiter."""

    def __init__(self, max_requests: int = 60, window_seconds: int = 60) -> None:
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self._hits: Dict[str, Deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()

    def allow(self, key: str) -> bool:
        if self.max_requests <= 0:
            return True
        now = time.monotonic()
        cutoff = now - self.window_seconds
        with self._lock:
            bucket = self._hits[key]
            while bucket and bucket[0] < cutoff:
                bucket.popleft()
            if len(bucket) >= self.max_requests:
                return False
            bucket.append(now)
            return True

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()


class RateLimitMiddleware(BaseHTTPMiddleware):
    """Rate-limit compute-intensive analysis and agent endpoints."""

    def __init__(
        self,
        app,
        limiter: SlidingWindowRateLimiter,
        protected_paths: Iterable[str] = ("/analyze", "/analyze/sample", "/agents/run"),
    ) -> None:
        super().__init__(app)
        self.limiter = limiter
        self.protected_paths = tuple(protected_paths)

    async def dispatch(self, request: Request, call_next):
        if request.method == "POST" and request.url.path in self.protected_paths:
            client_ip = request.client.host if request.client else "unknown"
            if not self.limiter.allow(f"{client_ip}:{request.url.path}"):
                return JSONResponse(
                    status_code=429,
                    content={"detail": "Rate limit exceeded. Please wait before submitting more requests."},
                )
        return await call_next(request)
