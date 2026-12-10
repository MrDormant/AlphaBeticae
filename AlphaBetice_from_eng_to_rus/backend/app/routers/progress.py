import json

from fastapi import APIRouter, Depends, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..cohort import MIN_COHORT_USERS, list_snapshots, maybe_snapshot, remember_profile
from ..config import MAX_PROGRESS_BYTES
from ..database import get_db
from ..errors import ApiError
from ..models import ProfileStats, Progress, User
from ..progress_guard import sanitize_progress
from ..schemas import AnalyticsOut, ProgressIn, ProgressOut, SnapshotOut, StatsOut
from ..security import current_user
from ..stats import summarize

router = APIRouter(tags=["progress"])


@router.get("/progress", response_model=ProgressOut)
def get_progress(user: User = Depends(current_user)):
    if user.progress is None:
        return ProgressOut(data={})
    return ProgressOut(data=user.progress.data or {}, updated_at=user.progress.updated_at)


@router.put("/progress", response_model=ProgressOut)
def save_progress(body: ProgressIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    clean = sanitize_progress(body.data)
    if len(json.dumps(clean, ensure_ascii=False).encode()) > MAX_PROGRESS_BYTES:
        raise ApiError(status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, "payload_too_large", "That progress is too large to save.")
    if user.progress is None:
        user.progress = Progress(data=clean)
    else:
        user.progress.data = clean
    remember_profile(db, user.id, clean)
    db.commit()
    db.refresh(user.progress)
    maybe_snapshot(db)
    return ProgressOut(data=user.progress.data, updated_at=user.progress.updated_at)


@router.get("/stats", response_model=StatsOut)
def get_stats(user: User = Depends(current_user)):
    data = user.progress.data if user.progress else {}
    return StatsOut(**summarize(data or {}))


def _public_snapshot(row) -> SnapshotOut:
    # Число учеников остаётся в базе и не уходит в браузер.
    return SnapshotOut(
        taken_at=row.taken_at,
        avg_reaction_ms=row.avg_reaction_ms,
        avg_answer_ms=row.avg_answer_ms,
        avg_accuracy=row.avg_accuracy,
        avg_motivation=row.avg_motivation,
        avg_lessons_done=row.avg_lessons_done,
        avg_stars=row.avg_stars,
        avg_sessions=row.avg_sessions,
        avg_cube_score=row.avg_cube_score,
    )


@router.get("/analytics", response_model=AnalyticsOut)
def analytics(db: Session = Depends(get_db), _: User = Depends(current_user)):
    people = db.scalar(select(func.count()).select_from(ProfileStats)) or 0
    if people < MIN_COHORT_USERS:
        return AnalyticsOut(every_hours=5, available=False, min_users=MIN_COHORT_USERS, snapshots=[])
    rows = [row for row in list_snapshots(db) if row.users >= MIN_COHORT_USERS]
    return AnalyticsOut(
        every_hours=5,
        available=True,
        min_users=MIN_COHORT_USERS,
        snapshots=[_public_snapshot(row) for row in rows],
    )
