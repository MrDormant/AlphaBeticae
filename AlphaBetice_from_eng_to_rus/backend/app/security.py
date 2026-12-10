from datetime import datetime, timedelta, timezone

import bcrypt
import jwt
from fastapi import Depends, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from .config import JWT_ALGORITHM, JWT_SECRET, TOKEN_TTL_DAYS
from .database import get_db
from .errors import ApiError
from .models import User

bearer = HTTPBearer(auto_error=False)

# Сравниваем пароль даже для несуществующего логина, чтобы по времени ответа нельзя было угадать логины.
_DUMMY_HASH = bcrypt.hashpw(b"dummy-password", bcrypt.gensalt()).decode()


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()


def verify_password(password: str, password_hash: str | None) -> bool:
    candidate = password.encode()[:72]
    return bcrypt.checkpw(candidate, (password_hash or _DUMMY_HASH).encode()) and password_hash is not None


# Строки из README и .env.example. Их длина уже больше 32, поэтому одной проверки длины мало.
PUBLISHED_JWT_SECRETS = {
    "dev-secret-change-me",
    "change-me-to-a-long-random-string",
    "замените-на-длинную-случайную-строку",
}


def assert_jwt_secret(secret: str) -> None:
    if not secret or secret.strip() in PUBLISHED_JWT_SECRETS or len(secret) < 32:
        raise RuntimeError(
            "Задайте свой JWT_SECRET случайной строкой не короче 32 символов. "
            "Примеры из инструкции сервер не принимает."
        )


def create_token(user: User) -> str:
    now = datetime.now(timezone.utc)
    payload = {
        "sub": str(user.id),
        "login": user.login,
        "ver": int(user.token_version or 0),
        "iat": now,
        "exp": now + timedelta(days=TOKEN_TTL_DAYS),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)


def current_user(
    creds: HTTPAuthorizationCredentials | None = Depends(bearer),
    db: Session = Depends(get_db),
) -> User:
    if creds is None:
        raise ApiError(status.HTTP_401_UNAUTHORIZED, "need_login", "Sign in to continue.")
    try:
        payload = jwt.decode(creds.credentials, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        user_id = int(payload["sub"])
        version = int(payload["ver"])
    except (jwt.PyJWTError, KeyError, ValueError):
        raise ApiError(status.HTTP_401_UNAUTHORIZED, "session_expired", "Your session expired. Sign in again.")
    user = db.get(User, user_id)
    if user is None or version != int(user.token_version or 0):
        raise ApiError(status.HTTP_401_UNAUTHORIZED, "session_expired", "Your session expired. Sign in again.")
    return user
