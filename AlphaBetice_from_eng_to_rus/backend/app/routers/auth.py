from fastapi import APIRouter, Depends, Request, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..database import get_db
from ..errors import ApiError
from ..models import Progress, User
from ..ratelimit import guard_auth
from ..schemas import AuthOut, LoginIn, RegisterIn, UserOut
from ..security import create_token, current_user, hash_password, verify_password

router = APIRouter(tags=["auth"])


def auth_response(user: User) -> AuthOut:
    return AuthOut(token=create_token(user), user=UserOut(login=user.login, created_at=user.created_at))


@router.post("/register", response_model=AuthOut, status_code=status.HTTP_201_CREATED)
def register(body: RegisterIn, request: Request, db: Session = Depends(get_db)):
    guard_auth(request, body.login, db)
    user = User(login=body.login, password_hash=hash_password(body.password))
    user.progress = Progress(data={})
    db.add(user)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise ApiError(status.HTTP_400_BAD_REQUEST, "register_failed", "Could not register. Choose another login or sign in.")
    db.refresh(user)
    return auth_response(user)


@router.post("/login", response_model=AuthOut)
def login(body: LoginIn, request: Request, db: Session = Depends(get_db)):
    guard_auth(request, body.login, db)
    user = db.scalar(select(User).where(User.login == body.login))
    if not verify_password(body.password, user.password_hash if user else None):
        raise ApiError(status.HTTP_401_UNAUTHORIZED, "bad_credentials", "Wrong login or password.")
    return auth_response(user)


@router.post("/logout")
def logout(user: User = Depends(current_user), db: Session = Depends(get_db)):
    user.token_version = int(user.token_version or 0) + 1
    db.commit()
    return {"ok": True}


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(current_user)):
    return UserOut(login=user.login, created_at=user.created_at)
