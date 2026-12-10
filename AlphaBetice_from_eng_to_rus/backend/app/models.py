from datetime import datetime

from sqlalchemy import JSON, DateTime, Float, ForeignKey, Integer, String, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .database import Base

JSONType = JSON().with_variant(JSONB(), "postgresql")


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    login: Mapped[str] = mapped_column(String(32), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(128))
    token_version: Mapped[int] = mapped_column(Integer, default=0, server_default="0")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    progress: Mapped["Progress"] = relationship(back_populates="user", uselist=False, cascade="all, delete-orphan")


class Progress(Base):
    __tablename__ = "progress"

    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    data: Mapped[dict] = mapped_column(JSONType, default=dict)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    user: Mapped[User] = relationship(back_populates="progress")


class ProfileStats(Base):
    """Цифры кабинета, которые сервер пересчитывает при каждом сохранении прогресса."""

    __tablename__ = "profile_stats"

    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    reaction_ms: Mapped[int | None] = mapped_column(Integer, nullable=True)
    answer_ms: Mapped[int | None] = mapped_column(Integer, nullable=True)
    accuracy: Mapped[float | None] = mapped_column(Float, nullable=True)
    motivation_score: Mapped[int] = mapped_column(Integer, default=0)
    lessons_done: Mapped[int] = mapped_column(Integer, default=0)
    stars: Mapped[int] = mapped_column(Integer, default=0)
    sessions: Mapped[int] = mapped_column(Integer, default=0)
    cube_score: Mapped[int] = mapped_column(Integer, default=0)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())


class AuthHit(Base):
    """Попытка входа. Нужна, чтобы лимит переживал перезапуск сервера."""

    __tablename__ = "auth_hits"

    id: Mapped[int] = mapped_column(primary_key=True)
    bucket: Mapped[str] = mapped_column(String(80), index=True)
    at: Mapped[float] = mapped_column(Float, index=True)


class CohortSnapshot(Base):
    """Усреднение всех учеников. Новая строка появляется не чаще чем раз в 5 часов."""

    __tablename__ = "cohort_snapshots"

    id: Mapped[int] = mapped_column(primary_key=True)
    taken_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), index=True)
    users: Mapped[int] = mapped_column(Integer, default=0)
    avg_reaction_ms: Mapped[float | None] = mapped_column(Float, nullable=True)
    avg_answer_ms: Mapped[float | None] = mapped_column(Float, nullable=True)
    avg_accuracy: Mapped[float | None] = mapped_column(Float, nullable=True)
    avg_motivation: Mapped[float | None] = mapped_column(Float, nullable=True)
    avg_lessons_done: Mapped[float | None] = mapped_column(Float, nullable=True)
    avg_stars: Mapped[float | None] = mapped_column(Float, nullable=True)
    avg_sessions: Mapped[float | None] = mapped_column(Float, nullable=True)
    avg_cube_score: Mapped[float | None] = mapped_column(Float, nullable=True)
