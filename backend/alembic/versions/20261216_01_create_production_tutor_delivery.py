"""Create authenticated production Tutor delivery records.

Revision ID: tutor_20261216_01
Revises: tutor_20261018_02
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

revision: str = "tutor_20261216_01"
down_revision: str | None = "tutor_20261018_02"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        "tutor_learner_access_grants",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("principal_id", sa.Uuid(), nullable=False),
        sa.Column("learner_id", sa.Uuid(), nullable=False),
        sa.Column("role", sa.String(length=24), nullable=False),
        sa.Column("active", sa.Boolean(), nullable=False),
        sa.Column("granted_by", sa.Uuid(), nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint("role IN ('parent', 'teacher')", name="ck_tutor_access_delegated_role"),
        sa.ForeignKeyConstraint(["learner_id"], ["learners.id"]),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "principal_id",
            "learner_id",
            "role",
            name="uq_tutor_access_principal_learner_role",
        ),
    )
    op.create_index(
        "ix_tutor_access_lookup",
        "tutor_learner_access_grants",
        ["principal_id", "learner_id", "active"],
    )

    op.create_table(
        "production_tutor_sessions",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("principal_id", sa.Uuid(), nullable=False),
        sa.Column("principal_role", sa.String(length=24), nullable=False),
        sa.Column("learner_id", sa.Uuid(), nullable=False),
        sa.Column("idempotency_key", sa.String(length=128), nullable=False),
        sa.Column("request_fingerprint", sa.String(length=64), nullable=False),
        sa.Column("status", sa.String(length=16), nullable=False),
        sa.Column("next_sequence", sa.Integer(), nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("closed_at", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint("next_sequence >= 1", name="ck_production_tutor_session_sequence"),
        sa.CheckConstraint(
            "status IN ('ACTIVE', 'CLOSED')", name="ck_production_tutor_session_status"
        ),
        sa.ForeignKeyConstraint(["learner_id"], ["learners.id"]),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "principal_id",
            "idempotency_key",
            name="uq_production_tutor_session_idempotency",
        ),
    )
    op.create_index(
        "ix_production_tutor_session_owner",
        "production_tutor_sessions",
        ["principal_id", "learner_id", "status"],
    )

    op.create_table(
        "production_tutor_messages",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("session_id", sa.Uuid(), nullable=False),
        sa.Column("principal_id", sa.Uuid(), nullable=False),
        sa.Column("learner_id", sa.Uuid(), nullable=False),
        sa.Column("sequence", sa.Integer(), nullable=False),
        sa.Column("idempotency_key", sa.String(length=128), nullable=False),
        sa.Column("request_fingerprint", sa.String(length=64), nullable=False),
        sa.Column("student_message", sa.Text(), nullable=False),
        sa.Column("response_language", sa.String(length=16), nullable=False),
        sa.Column("active_skill_id", sa.String(length=64), nullable=True),
        sa.Column("state", sa.String(length=16), nullable=False),
        sa.Column("workflow_status", sa.String(length=48), nullable=True),
        sa.Column("safe_message", sa.Text(), nullable=True),
        sa.Column("response_text", sa.Text(), nullable=True),
        sa.Column("confirmed_skill_id", sa.String(length=64), nullable=True),
        sa.Column("decision_id", sa.Uuid(), nullable=True),
        sa.Column("result_json", sa.JSON(), nullable=True),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.CheckConstraint("sequence >= 1", name="ck_production_tutor_message_sequence"),
        sa.CheckConstraint(
            "state IN ('PENDING', 'COMPLETED', 'FAILED')",
            name="ck_production_tutor_message_state",
        ),
        sa.ForeignKeyConstraint(["learner_id"], ["learners.id"]),
        sa.ForeignKeyConstraint(
            ["session_id"], ["production_tutor_sessions.id"], ondelete="CASCADE"
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint(
            "session_id",
            "idempotency_key",
            name="uq_production_tutor_message_idempotency",
        ),
        sa.UniqueConstraint("session_id", "sequence", name="uq_production_tutor_message_sequence"),
    )
    op.create_index(
        "ix_production_tutor_message_history",
        "production_tutor_messages",
        ["session_id", "sequence"],
    )

    op.create_table(
        "production_tutor_rate_buckets",
        sa.Column("bucket_key", sa.String(length=128), nullable=False),
        sa.Column("window_started_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("request_count", sa.Integer(), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint("request_count >= 1", name="ck_tutor_rate_positive"),
        sa.PrimaryKeyConstraint("bucket_key"),
    )
    op.create_index(
        op.f("ix_production_tutor_rate_buckets_expires_at"),
        "production_tutor_rate_buckets",
        ["expires_at"],
    )


def downgrade() -> None:
    op.drop_index(
        op.f("ix_production_tutor_rate_buckets_expires_at"),
        table_name="production_tutor_rate_buckets",
    )
    op.drop_table("production_tutor_rate_buckets")
    op.drop_index("ix_production_tutor_message_history", table_name="production_tutor_messages")
    op.drop_table("production_tutor_messages")
    op.drop_index("ix_production_tutor_session_owner", table_name="production_tutor_sessions")
    op.drop_table("production_tutor_sessions")
    op.drop_index("ix_tutor_access_lookup", table_name="tutor_learner_access_grants")
    op.drop_table("tutor_learner_access_grants")
