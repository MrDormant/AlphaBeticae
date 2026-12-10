import asyncio
import logging
from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from .database import SessionLocal
from .models import CohortSnapshot, ProfileStats, Progress
from .stats import summarize

log = logging.getLogger("alfabetica")

EVERY = timedelta(hours=5)
CHECK_SECONDS = 15 * 60
MIN_COHORT_USERS = 5


def _aware(value: datetime | None) -> datetime | None:
    if value is not None and value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value


def _mean(values: list[float | int]) -> float | None:
    if not values:
        return None
    return sum(values) / len(values)


def remember_profile(db: Session, user_id: int, data: dict | None) -> ProfileStats:
    summary = summarize(data or {})
    row = db.get(ProfileStats, user_id)
    if row is None:
        row = ProfileStats(user_id=user_id)
        db.add(row)
    row.reaction_ms = summary["reaction_ms"]
    row.answer_ms = summary["answer_ms"]
    row.accuracy = summary["accuracy"]
    row.motivation_score = summary["motivation_score"]
    row.lessons_done = summary["lessons_done"]
    row.stars = summary["stars"]
    row.sessions = summary["sessions"]
    row.cube_score = int((data or {}).get("cubeScore") or 0)
    return row


def _backfill(db: Session) -> None:
    known = set(db.scalars(select(ProfileStats.user_id)))
    for progress in db.scalars(select(Progress)):
        if progress.user_id in known:
            continue
        remember_profile(db, progress.user_id, progress.data or {})


def maybe_snapshot(db: Session) -> CohortSnapshot | None:
    _backfill(db)
    rows = list(db.scalars(select(ProfileStats)))
    if len(rows) < MIN_COHORT_USERS:
        db.commit()
        return None
    last = db.scalar(select(CohortSnapshot).order_by(CohortSnapshot.taken_at.desc()))
    now = datetime.now(timezone.utc)
    taken = _aware(last.taken_at) if last else None
    if taken is not None and now - taken < EVERY and (last.users or 0) >= MIN_COHORT_USERS:
        db.commit()
        return None
    snap = CohortSnapshot(
        taken_at=now,
        users=len(rows),
        avg_reaction_ms=_mean([r.reaction_ms for r in rows if r.reaction_ms is not None]),
        avg_answer_ms=_mean([r.answer_ms for r in rows if r.answer_ms is not None]),
        avg_accuracy=_mean([r.accuracy for r in rows if r.accuracy is not None]),
        avg_motivation=_mean([r.motivation_score for r in rows]),
        avg_lessons_done=_mean([r.lessons_done for r in rows]),
        avg_stars=_mean([r.stars for r in rows]),
        avg_sessions=_mean([r.sessions for r in rows]),
        avg_cube_score=_mean([r.cube_score for r in rows]),
    )
    db.add(snap)
    db.commit()
    db.refresh(snap)
    return snap


def list_snapshots(db: Session, limit: int = 24) -> list[CohortSnapshot]:
    return list(db.scalars(select(CohortSnapshot).order_by(CohortSnapshot.taken_at.desc()).limit(limit)))


async def cohort_loop() -> None:
    while True:
        try:
            db = SessionLocal()
            try:
                maybe_snapshot(db)
            finally:
                db.close()
        except Exception:
            log.exception("Не удалось записать общий срез учеников")
        await asyncio.sleep(CHECK_SECONDS)
