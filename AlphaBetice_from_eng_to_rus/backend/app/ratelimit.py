import threading
import time

from fastapi import HTTPException, Request, status

WINDOW_SECONDS = 10 * 60
MAX_ATTEMPTS = 8
_lock = threading.Lock()
_hits: dict[str, list[float]] = {}


def guard_auth(request: Request) -> None:
    host = request.client.host if request.client else "unknown"
    now = time.monotonic()
    with _lock:
        if len(_hits) > 2000:
            _hits.clear()
        recent = [stamp for stamp in _hits.get(host, []) if now - stamp < WINDOW_SECONDS]
        if len(recent) >= MAX_ATTEMPTS:
            _hits[host] = recent
            raise HTTPException(
                status.HTTP_429_TOO_MANY_REQUESTS,
                "Слишком много попыток. Подождите десять минут.",
            )
        recent.append(now)
        _hits[host] = recent
