"""Durable records for the authenticated Adaptive Tutor delivery API."""

from datetime import datetime
from uuid import UUID, uuid4

from sqlalchemy import (
    JSON,
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    Uuid,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.shared.database.base import Base


class TutorLearnerAccessGrantModel(Base):
    __tablename__ = "tutor_learner_access_grants"
    __table_args__ = (
        UniqueConstraint(
            "principal_id", "learner_id", "role", name="uq_tutor_access_principal_learner_role"
        ),
        CheckConstraint("role IN ('parent', 'teacher')", name="ck_tutor_access_delegated_role"),
        Index("ix_tutor_access_lookup", "principal_id", "learner_id", "active"),
    )

    id: Mapped[UUID] = mapped_column(Uuid, primary_key=True, default=uuid4)
    principal_id: Mapped[UUID] = mapped_column(Uuid, nullable=False)
    learner_id: Mapped[UUID] = mapped_column(ForeignKey("learners.id"), nullable=False)
    role: Mapped[str] = mapped_column(String(24), nullable=False)
    active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    granted_by: Mapped[UUID] = mapped_column(Uuid, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class ProductionTutorSessionModel(Base):
    __tablename__ = "production_tutor_sessions"
    __table_args__ = (
        UniqueConstraint(
            "principal_id", "idempotency_key", name="uq_production_tutor_session_idempotency"
        ),
        CheckConstraint(
            "status IN ('ACTIVE', 'CLOSED')", name="ck_production_tutor_session_status"
        ),
        CheckConstraint("next_sequence >= 1", name="ck_production_tutor_session_sequence"),
        Index("ix_production_tutor_session_owner", "principal_id", "learner_id", "status"),
    )

    id: Mapped[UUID] = mapped_column(Uuid, primary_key=True, default=uuid4)
    principal_id: Mapped[UUID] = mapped_column(Uuid, nullable=False)
    principal_role: Mapped[str] = mapped_column(String(24), nullable=False)
    learner_id: Mapped[UUID] = mapped_column(ForeignKey("learners.id"), nullable=False)
    idempotency_key: Mapped[str] = mapped_column(String(128), nullable=False)
    request_fingerprint: Mapped[str] = mapped_column(String(64), nullable=False)
    status: Mapped[str] = mapped_column(String(16), nullable=False, default="ACTIVE")
    next_sequence: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    closed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class ProductionTutorMessageModel(Base):
    __tablename__ = "production_tutor_messages"
    __table_args__ = (
        UniqueConstraint(
            "session_id", "idempotency_key", name="uq_production_tutor_message_idempotency"
        ),
        UniqueConstraint("session_id", "sequence", name="uq_production_tutor_message_sequence"),
        CheckConstraint("sequence >= 1", name="ck_production_tutor_message_sequence"),
        CheckConstraint(
            "state IN ('PENDING', 'COMPLETED', 'FAILED')",
            name="ck_production_tutor_message_state",
        ),
        Index("ix_production_tutor_message_history", "session_id", "sequence"),
    )

    id: Mapped[UUID] = mapped_column(Uuid, primary_key=True, default=uuid4)
    session_id: Mapped[UUID] = mapped_column(
        ForeignKey("production_tutor_sessions.id", ondelete="CASCADE"), nullable=False
    )
    principal_id: Mapped[UUID] = mapped_column(Uuid, nullable=False)
    learner_id: Mapped[UUID] = mapped_column(ForeignKey("learners.id"), nullable=False)
    sequence: Mapped[int] = mapped_column(Integer, nullable=False)
    idempotency_key: Mapped[str] = mapped_column(String(128), nullable=False)
    request_fingerprint: Mapped[str] = mapped_column(String(64), nullable=False)
    student_message: Mapped[str] = mapped_column(Text, nullable=False)
    response_language: Mapped[str] = mapped_column(String(16), nullable=False)
    active_skill_id: Mapped[str | None] = mapped_column(String(64))
    state: Mapped[str] = mapped_column(String(16), nullable=False, default="PENDING")
    workflow_status: Mapped[str | None] = mapped_column(String(48))
    safe_message: Mapped[str | None] = mapped_column(Text)
    response_text: Mapped[str | None] = mapped_column(Text)
    confirmed_skill_id: Mapped[str | None] = mapped_column(String(64))
    decision_id: Mapped[UUID | None] = mapped_column(Uuid)
    result_json: Mapped[dict[str, object] | None] = mapped_column(JSON)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class ProductionTutorRateBucketModel(Base):
    __tablename__ = "production_tutor_rate_buckets"
    __table_args__ = (CheckConstraint("request_count >= 1", name="ck_tutor_rate_positive"),)

    bucket_key: Mapped[str] = mapped_column(String(128), primary_key=True)
    window_started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    request_count: Mapped[int] = mapped_column(Integer, nullable=False)
    expires_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, index=True
    )
