import time

from fastapi import Request, status
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from .errors import ApiError
from .models import AuthHit

WINDOW_SECONDS = 10 * 60
LOGIN_MAX = 8
IP_MAX = 80


def guard_auth(request: Request, login: str, db: Session) -> None:
    """Восемь ошибок на один логин и отдельный высокий потолок на адрес.

    Школьный класс часто выходит в сеть с одного адреса, поэтому адрес сам по
    себе не должен запирать всех. Подбор одного пароля по-прежнему упирается
    в лимит логина. Записи лежат в базе и не обнуляются при перезапуске.
    """
    now = time.time()
    cutoff = now - WINDOW_SECONDS
    host = request.client.host if request.client else "unknown"
    ip_key = f"ip:{host}"[:80]
    login_key = f"login:{login}"[:80]
    db.execute(delete(AuthHit).where(AuthHit.at < cutoff))
    ip_count = db.scalar(select(func.count()).select_from(AuthHit).where(AuthHit.bucket == ip_key, AuthHit.at >= cutoff)) or 0
    login_count = db.scalar(select(func.count()).select_from(AuthHit).where(AuthHit.bucket == login_key, AuthHit.at >= cutoff)) or 0
    if ip_count >= IP_MAX or login_count >= LOGIN_MAX:
        db.commit()
        raise ApiError(status.HTTP_429_TOO_MANY_REQUESTS, "rate_limited", "Too many attempts. Wait ten minutes.")
    db.add(AuthHit(bucket=ip_key, at=now))
    db.add(AuthHit(bucket=login_key, at=now))
    db.commit()
