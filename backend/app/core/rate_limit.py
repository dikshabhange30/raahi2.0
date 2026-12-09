import os
import time
from collections import defaultdict


class SlidingWindowRateLimiter:
    """
    In-memory sliding-window rate limiter keyed by (client_ip, route_path).
    Protects authentication endpoints against brute-force and spam bursts.
    """

    def __init__(
        self,
        max_requests: int = 10,
        window_seconds: int = 60,
        bypass_in_tests: bool = True,
    ) -> None:
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self.bypass_in_tests = bypass_in_tests
        self._hits: dict[tuple[str, str], list[float]] = defaultdict(list)

    def reset(self) -> None:
        self._hits.clear()

    def is_allowed(self, client_ip: str, path: str) -> bool:
        if self.bypass_in_tests and os.getenv("PYTEST_CURRENT_TEST"):
            return True

        now = time.monotonic()
        cutoff = now - self.window_seconds
        key = (client_ip or "unknown", path)

        recent = [ts for ts in self._hits[key] if ts > cutoff]
        if len(recent) >= self.max_requests:
            self._hits[key] = recent
            return False

        recent.append(now)
        self._hits[key] = recent
        return True


auth_rate_limiter = SlidingWindowRateLimiter(
    max_requests=10,
    window_seconds=60,
    bypass_in_tests=True,
)