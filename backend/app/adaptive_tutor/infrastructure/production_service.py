"""Authenticated, durable Adaptive Tutor session and message service."""

import hashlib
import json
from collections.abc import Callable
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from uuid import NAMESPACE_URL, UUID, uuid4, uuid5

from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.adaptive_tutor.application.generation import MAX_CONVERSATION_CHARS, GenerationStatus
from app.adaptive_tutor.application.orchestration import (
    TutorOrchestrator,
    TutorWorkflowRequest,
    TutorWorkflowResult,
    TutorWorkflowStatus,
)
from app.adaptive_tutor.application.skill_mapper_contracts import ConversationTurn
from app.adaptive_tutor.application.verification import VerificationOutcome
from app.adaptive_tutor.domain import ConversationRole
from app.adaptive_tutor.infrastructure.production_models import (
    ProductionTutorMessageModel,
    ProductionTutorRateBucketModel,
    ProductionTutorSessionModel,
    TutorLearnerAccessGrantModel,
)
from app.adaptive_tutor.infrastructure.shadow_mode import CONTROLLER_POLICY_VERSION
from app.adaptive_tutor.infrastructure.tutor_history import (
    SqlAlchemyTutorHistoryRepository,
    TutorHistoryEvent,
    TutorHistoryEventStatus,
    TutorHistoryEventType,
)
from app.shared.auth import AuthenticatedPrincipal, PrincipalRole
from app.shared.learner.repository import SqlAlchemyLearnerRepository


class ProductionTutorError(RuntimeError):
    def __init__(self, code: str, http_status: int) -> None:
        super().__init__(code)
        self.code = code
        self.http_status = http_status


@dataclass(frozen=True, slots=True)
class ProductionTutorSession:
    session_id: UUID
    learner_id: UUID
    expires_at: datetime


@dataclass(frozen=True, slots=True)
class ProductionTutorMessage:
    session_id: UUID
    message_id: UUID
    sequence: int
    occurred_at: datetime
    result: TutorWorkflowResult


def _utc(value: datetime) -> datetime:
    return value if value.tzinfo is not None else value.replace(tzinfo=UTC)


def _fingerprint(payload: dict[str, object]) -> str:
    encoded = json.dumps(payload, sort_keys=True, separators=(",", ":")).encode()
    return hashlib.sha256(encoded).hexdigest()


class SqlAlchemyTutorAccessAuthorizer:
    def __init__(self, session: Session) -> None:
        self._session = session

    def resolve_learner(
        self,
        principal: AuthenticatedPrincipal,
        requested_learner_id: UUID | None,
    ) -> UUID:
        if principal.role is PrincipalRole.LEARNER:
            learner_id = principal.learner_id
            if learner_id is None or (
                requested_learner_id is not None and requested_learner_id != learner_id
            ):
                raise ProductionTutorError("LEARNER_NOT_FOUND", 404)
        else:
            if requested_learner_id is None:
                raise ProductionTutorError("LEARNER_ID_REQUIRED", 400)
            learner_id = requested_learner_id
            if principal.role is not PrincipalRole.ADMINISTRATOR and not self.is_authorized(
                principal, learner_id
            ):
                raise ProductionTutorError("LEARNER_NOT_FOUND", 404)
        if SqlAlchemyLearnerRepository(self._session).get(learner_id) is None:
            raise ProductionTutorError("LEARNER_NOT_FOUND", 404)
        return learner_id

    def is_authorized(self, principal: AuthenticatedPrincipal, learner_id: UUID) -> bool:
        if principal.role is PrincipalRole.ADMINISTRATOR:
            return True
        if principal.role is PrincipalRole.LEARNER:
            return principal.learner_id == learner_id
        grant = self._session.scalar(
            select(TutorLearnerAccessGrantModel.id).where(
                TutorLearnerAccessGrantModel.principal_id == principal.principal_id,
                TutorLearnerAccessGrantModel.learner_id == learner_id,
                TutorLearnerAccessGrantModel.role == principal.role.value,
                TutorLearnerAccessGrantModel.active.is_(True),
            )
        )
        return grant is not None


class SqlAlchemyTutorRateLimiter:
    """Database-backed fixed-window limiter shared by every API worker."""

    def __init__(self, session: Session) -> None:
        self._session = session

    def check(
        self,
        *,
        principal_id: UUID,
        action: str,
        limit: int,
        window_seconds: int,
        now: datetime | None = None,
    ) -> None:
        if limit < 1 or window_seconds < 1:
            raise ProductionTutorError("RATE_LIMIT_CONFIGURATION_INVALID", 503)
        current = now or datetime.now(UTC)
        epoch = int(current.timestamp())
        window_epoch = epoch - (epoch % window_seconds)
        window_start = datetime.fromtimestamp(window_epoch, UTC)
        raw_key = f"{principal_id}:{action}:{window_epoch}:{window_seconds}"
        bucket_key = hashlib.sha256(raw_key.encode()).hexdigest()
        self._session.execute(
            delete(ProductionTutorRateBucketModel).where(
                ProductionTutorRateBucketModel.expires_at < current
            )
        )
        bucket = self._session.scalar(
            select(ProductionTutorRateBucketModel)
            .where(ProductionTutorRateBucketModel.bucket_key == bucket_key)
            .with_for_update()
        )
        if bucket is None:
            bucket = ProductionTutorRateBucketModel(
                bucket_key=bucket_key,
                window_started_at=window_start,
                request_count=1,
                expires_at=window_start + timedelta(seconds=window_seconds),
            )
            self._session.add(bucket)
        elif bucket.request_count >= limit:
            raise ProductionTutorError("RATE_LIMITED", 429)
        else:
            bucket.request_count += 1
        try:
            self._session.commit()
        except IntegrityError as error:
            self._session.rollback()
            bucket = self._session.scalar(
                select(ProductionTutorRateBucketModel)
                .where(ProductionTutorRateBucketModel.bucket_key == bucket_key)
                .with_for_update()
            )
            if bucket is None:
                raise ProductionTutorError("RATE_LIMITED", 429) from error
            if bucket.request_count >= limit:
                raise ProductionTutorError("RATE_LIMITED", 429) from error
            bucket.request_count += 1
            self._session.commit()


class ProductionTutorService:
    def __init__(
        self,
        session: Session,
        orchestrator_factory: Callable[[], TutorOrchestrator],
        *,
        session_lifetime: timedelta = timedelta(minutes=30),
        freshness_ms: int = 60_000,
    ) -> None:
        if session_lifetime <= timedelta(0):
            raise ValueError("session lifetime must be positive")
        self._db = session
        self._orchestrator_factory = orchestrator_factory
        self._session_lifetime = session_lifetime
        self._freshness_ms = freshness_ms
        self._access = SqlAlchemyTutorAccessAuthorizer(session)
        self._history = SqlAlchemyTutorHistoryRepository(session)

    def start_session(
        self,
        principal: AuthenticatedPrincipal,
        *,
        requested_learner_id: UUID | None,
        idempotency_key: str,
        now: datetime | None = None,
    ) -> ProductionTutorSession:
        current = now or datetime.now(UTC)
        learner_id = self._access.resolve_learner(principal, requested_learner_id)
        fingerprint = _fingerprint({"learner_id": str(learner_id)})
        existing = self._db.scalar(
            select(ProductionTutorSessionModel).where(
                ProductionTutorSessionModel.principal_id == principal.principal_id,
                ProductionTutorSessionModel.idempotency_key == idempotency_key,
            )
        )
        if existing is not None:
            if existing.request_fingerprint != fingerprint:
                raise ProductionTutorError("IDEMPOTENCY_KEY_CONFLICT", 409)
            return self._session_projection(existing)

        row = ProductionTutorSessionModel(
            principal_id=principal.principal_id,
            principal_role=principal.role.value,
            learner_id=learner_id,
            idempotency_key=idempotency_key,
            request_fingerprint=fingerprint,
            expires_at=current + self._session_lifetime,
        )
        self._db.add(row)
        try:
            self._db.commit()
            self._db.refresh(row)
        except IntegrityError as error:
            self._db.rollback()
            replay = self._db.scalar(
                select(ProductionTutorSessionModel).where(
                    ProductionTutorSessionModel.principal_id == principal.principal_id,
                    ProductionTutorSessionModel.idempotency_key == idempotency_key,
                )
            )
            if replay is None or replay.request_fingerprint != fingerprint:
                raise ProductionTutorError("IDEMPOTENCY_KEY_CONFLICT", 409) from error
            row = replay
        return self._session_projection(row)

    def send_message(
        self,
        principal: AuthenticatedPrincipal,
        session_id: UUID,
        *,
        student_message: str,
        response_language: str,
        active_skill_id: str | None,
        idempotency_key: str,
        now: datetime | None = None,
    ) -> ProductionTutorMessage:
        current = now or datetime.now(UTC)
        tutor_session = self._owned_session(principal, session_id, current, lock=True)
        fingerprint = _fingerprint(
            {
                "student_message": student_message,
                "response_language": response_language,
                "active_skill_id": active_skill_id,
            }
        )
        existing = self._db.scalar(
            select(ProductionTutorMessageModel).where(
                ProductionTutorMessageModel.session_id == session_id,
                ProductionTutorMessageModel.idempotency_key == idempotency_key,
            )
        )
        if existing is not None:
            return self._replay(existing, fingerprint)

        prior = self._prior_messages(session_id)
        anchor_skill = active_skill_id or next(
            (item.confirmed_skill_id for item in reversed(prior) if item.confirmed_skill_id), None
        )
        row = ProductionTutorMessageModel(
            session_id=session_id,
            principal_id=principal.principal_id,
            learner_id=tutor_session.learner_id,
            sequence=tutor_session.next_sequence,
            idempotency_key=idempotency_key,
            request_fingerprint=fingerprint,
            student_message=student_message,
            response_language=response_language,
            active_skill_id=anchor_skill,
            state="PENDING",
        )
        tutor_session.next_sequence += 1
        self._db.add(row)
        try:
            self._db.commit()
            self._db.refresh(row)
        except IntegrityError as error:
            self._db.rollback()
            replay = self._db.scalar(
                select(ProductionTutorMessageModel).where(
                    ProductionTutorMessageModel.session_id == session_id,
                    ProductionTutorMessageModel.idempotency_key == idempotency_key,
                )
            )
            if replay is None:
                raise ProductionTutorError("CONCURRENT_SESSION_UPDATE", 409) from error
            return self._replay(replay, fingerprint)

        try:
            result = self._orchestrator_factory().run(
                TutorWorkflowRequest(
                    learner_id=tutor_session.learner_id,
                    student_message=student_message,
                    response_language=response_language,
                    conversation_context=_conversation(prior),
                    active_skill_id=anchor_skill,
                    session_id=session_id,
                    interaction_id=str(row.id),
                    interaction_sequence=row.sequence,
                    as_of=current,
                    max_age_ms=self._freshness_ms,
                )
            )
        except Exception as error:
            row.state = "FAILED"
            row.safe_message = "The Tutor is temporarily unavailable."
            row.completed_at = current
            self._db.commit()
            raise ProductionTutorError("TUTOR_DEPENDENCY_UNAVAILABLE", 503) from error

        row.state = "COMPLETED"
        row.workflow_status = result.status.value
        row.safe_message = result.safe_message
        row.response_text = result.response_text
        row.confirmed_skill_id = result.confirmed_skill_id
        row.result_json = result.model_dump(mode="json")
        row.completed_at = current
        if (
            result.confirmed_skill_id is not None
            and result.assistance_level is not None
            and result.controller_reason_codes
        ):
            row.decision_id = uuid4()
        self._db.commit()
        self._ensure_history(row, result)
        return self._message_projection(row, result)

    def close_session(
        self,
        principal: AuthenticatedPrincipal,
        session_id: UUID,
        *,
        now: datetime | None = None,
    ) -> None:
        current = now or datetime.now(UTC)
        row = self._owned_session(principal, session_id, current, allow_closed=True)
        if row.status == "CLOSED":
            return
        row.status = "CLOSED"
        row.closed_at = current
        self._db.commit()

    def _owned_session(
        self,
        principal: AuthenticatedPrincipal,
        session_id: UUID,
        now: datetime,
        *,
        lock: bool = False,
        allow_closed: bool = False,
    ) -> ProductionTutorSessionModel:
        query = select(ProductionTutorSessionModel).where(
            ProductionTutorSessionModel.id == session_id,
            ProductionTutorSessionModel.principal_id == principal.principal_id,
            ProductionTutorSessionModel.principal_role == principal.role.value,
        )
        if lock:
            query = query.with_for_update()
        row = self._db.scalar(query)
        if row is None or not self._access.is_authorized(principal, row.learner_id):
            raise ProductionTutorError("TUTOR_SESSION_NOT_FOUND", 404)
        if row.status != "ACTIVE" and not allow_closed:
            raise ProductionTutorError("TUTOR_SESSION_CLOSED", 409)
        if _utc(row.expires_at) <= now:
            if row.status == "ACTIVE":
                row.status = "CLOSED"
                row.closed_at = now
                self._db.commit()
            raise ProductionTutorError("TUTOR_SESSION_EXPIRED", 410)
        return row

    def _prior_messages(self, session_id: UUID) -> list[ProductionTutorMessageModel]:
        return list(
            self._db.scalars(
                select(ProductionTutorMessageModel)
                .where(
                    ProductionTutorMessageModel.session_id == session_id,
                    ProductionTutorMessageModel.state == "COMPLETED",
                )
                .order_by(ProductionTutorMessageModel.sequence)
            ).all()
        )

    def _replay(self, row: ProductionTutorMessageModel, fingerprint: str) -> ProductionTutorMessage:
        if row.request_fingerprint != fingerprint:
            raise ProductionTutorError("IDEMPOTENCY_KEY_CONFLICT", 409)
        if row.state == "PENDING":
            raise ProductionTutorError("IDEMPOTENT_REQUEST_IN_PROGRESS", 409)
        if row.state == "FAILED" or row.result_json is None:
            raise ProductionTutorError("TUTOR_DEPENDENCY_UNAVAILABLE", 503)
        result = TutorWorkflowResult.model_validate(row.result_json)
        self._ensure_history(row, result)
        return self._message_projection(row, result)

    def _ensure_history(
        self, row: ProductionTutorMessageModel, result: TutorWorkflowResult
    ) -> None:
        if row.decision_id is None or row.confirmed_skill_id is None or row.completed_at is None:
            return
        common = {
            "decision_id": row.decision_id,
            "learner_id": row.learner_id,
            "skill_id": row.confirmed_skill_id,
            "session_id": row.session_id,
            "interaction_id": str(row.id),
            "interaction_sequence": row.sequence,
            "occurred_at": _utc(row.completed_at),
            "provenance": "PRODUCTION_TUTOR_API",
        }
        events: list[tuple[int, str, TutorHistoryEvent]] = []
        events.append(
            (
                1,
                "selection",
                TutorHistoryEvent(
                    event_id=uuid5(NAMESPACE_URL, f"{row.id}:selection"),
                    idempotency_key=f"production:{row.id}:selection",
                    event_sequence=1,
                    event_type=TutorHistoryEventType.ASSISTANCE_SELECTED,
                    assistance_level=result.assistance_level,
                    policy_version=CONTROLLER_POLICY_VERSION,
                    reason_codes=result.controller_reason_codes,
                    **common,
                ),
            )
        )
        if result.generation_status is not None:
            generated = result.generation_status is GenerationStatus.DRAFT_GENERATED
            events.append(
                (
                    2,
                    "generated",
                    TutorHistoryEvent(
                        event_id=uuid5(NAMESPACE_URL, f"{row.id}:generated"),
                        idempotency_key=f"production:{row.id}:generated",
                        event_sequence=2,
                        event_type=TutorHistoryEventType.RESPONSE_GENERATED,
                        status=(
                            TutorHistoryEventStatus.GENERATED
                            if generated
                            else TutorHistoryEventStatus.GENERATION_FAILED
                        ),
                        **common,
                    ),
                )
            )
        if result.verification_outcome is not None:
            verification_status = {
                VerificationOutcome.PASS: TutorHistoryEventStatus.PASS,
                VerificationOutcome.FAIL: TutorHistoryEventStatus.FAIL,
                VerificationOutcome.INDETERMINATE: TutorHistoryEventStatus.INDETERMINATE,
            }[result.verification_outcome]
            events.append(
                (
                    3,
                    "verified",
                    TutorHistoryEvent(
                        event_id=uuid5(NAMESPACE_URL, f"{row.id}:verified"),
                        idempotency_key=f"production:{row.id}:verified",
                        event_sequence=3,
                        event_type=TutorHistoryEventType.RESPONSE_VERIFIED,
                        status=verification_status,
                        **common,
                    ),
                )
            )
        approved = result.status is TutorWorkflowStatus.APPROVED_RESPONSE
        events.append(
            (
                4,
                "authorized",
                TutorHistoryEvent(
                    event_id=uuid5(NAMESPACE_URL, f"{row.id}:authorized"),
                    idempotency_key=f"production:{row.id}:authorized",
                    event_sequence=4,
                    event_type=TutorHistoryEventType.DELIVERY_AUTHORIZED,
                    status=(
                        TutorHistoryEventStatus.AUTHORIZED
                        if approved
                        else TutorHistoryEventStatus.DENIED
                    ),
                    **common,
                ),
            )
        )
        if approved:
            events.append(
                (
                    5,
                    "delivered",
                    TutorHistoryEvent(
                        event_id=uuid5(NAMESPACE_URL, f"{row.id}:delivered"),
                        idempotency_key=f"production:{row.id}:delivered",
                        event_sequence=5,
                        event_type=TutorHistoryEventType.RESPONSE_DELIVERED,
                        status=TutorHistoryEventStatus.DELIVERED,
                        **common,
                    ),
                )
            )
        for _sequence, _label, event in events:
            self._history.append(event)

    @staticmethod
    def _session_projection(row: ProductionTutorSessionModel) -> ProductionTutorSession:
        return ProductionTutorSession(
            session_id=row.id,
            learner_id=row.learner_id,
            expires_at=_utc(row.expires_at),
        )

    @staticmethod
    def _message_projection(
        row: ProductionTutorMessageModel, result: TutorWorkflowResult
    ) -> ProductionTutorMessage:
        occurred_at = row.completed_at or row.created_at
        return ProductionTutorMessage(
            session_id=row.session_id,
            message_id=row.id,
            sequence=row.sequence,
            occurred_at=_utc(occurred_at),
            result=result,
        )


def _conversation(rows: list[ProductionTutorMessageModel]) -> tuple[ConversationTurn, ...]:
    turns: list[ConversationTurn] = []
    chars = 0
    for row in reversed(rows):
        tutor_text = row.response_text or row.safe_message
        pair = [
            ConversationTurn(role=ConversationRole.LEARNER, message=row.student_message),
        ]
        if tutor_text:
            pair.append(ConversationTurn(role=ConversationRole.TUTOR, message=tutor_text))
        pair_chars = sum(len(turn.message) for turn in pair)
        if len(turns) + len(pair) > 8 or chars + pair_chars > MAX_CONVERSATION_CHARS:
            break
        turns[0:0] = pair
        chars += pair_chars
    return tuple(turns)
