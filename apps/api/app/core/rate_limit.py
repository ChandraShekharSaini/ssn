import time
from collections import defaultdict, deque

from fastapi import Request

from app.core.exceptions import AppError


class RateLimitedError(AppError):
    status_code, code = 429, "rate_limited"


class SlidingWindow:
    """In-process limiter; correct for the single-instance deployment this app targets."""

    # Initialize the limit and window; callers pass the key (IP for public leads or user ID for imports)

    # Public check-in submissions: 20 requests per 60 seconds per IP by default.
    #Lead imports: 10 imports per 60 seconds per signed-in user.
    # Login attempts 5 attempts per 5 minutes.
    # These settings are in app/core/config.py.

    def __init__(self, limit: int, window_seconds: int) -> None:
        self.limit, self.window = limit, window_seconds
        self._hits: dict[str, deque[float]] = defaultdict(deque)

    # Record a request and reject it when the key exceeds the limit within the sliding window.
    def check(self, key: str) -> None:
        now = time.monotonic()
        q = self._hits[key]
        while q and now - q[0] > self.window:
            q.popleft()
        if len(q) >= self.limit:
            raise RateLimitedError("Too many requests. Please wait a moment and try again.")
        q.append(now)


# Resolve the client IP from the proxy header or fall back to the direct connection address.

   # Extract the original client's IP address forwarded by the Nginx reverse proxy.
    # If the proxy header is unavailable, use the IP address of the direct connection.
    # Return "unknown" if the request does not contain any client connection information.
def client_ip(request: Request) -> str:
    # Nginx sets X-Real-IP from the socket address; only trust it from the proxy network.
    return request.headers.get("X-Real-IP") or (request.client.host if request.client else "unknown")
