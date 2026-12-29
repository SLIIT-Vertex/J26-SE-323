import base64
import hashlib
import hmac
import json
from datetime import UTC, datetime, timedelta
from uuid import UUID, uuid4

import pytest
from pydantic import SecretStr
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.adaptive_tutor.application.context_assembly import ContextEvidenceOrigin
from app.adaptive_tutor.application.generation import GenerationStatus
from app.adaptive_tutor.application.orchestration import TutorWorkflowResult, TutorWorkflowStatus
from app.adaptive_tutor.application.verification import VerificationOutcome
from app.adaptive_tutor.domain import AssistanceLevel, DecisionReasonCode
from app.adaptive_tutor.infrastructure.production_models import (
    ProductionTutorMessageModel,
    TutorLearnerAccessGrantModel,
)
from app.adaptive_tutor.infrastructure.production_service import (
    ProductionTutorError,
    ProductionTutorService,
    SqlAlchemyTutorRateLimiter,
)
from app.adaptive_tutor.infrastructure.tutor_history import (
    TutorHistoryEventType,
    TutorInteractionEventModel,
)
from app.config import Settings
from app.shared.auth import (
    AuthenticatedPrincipal,
    AuthTokenError,
    PrincipalRole,
    decode_tutor_access_token,
)
from app.shared.database.base import Base
from app.shared.learner.model import LearnerModel

LEARNER_ID = UUID("00000000-0000-4000-8000-000000000111")
OTHER_LEARNER_ID = UUID("00000000-0000-4000-8000-000000000112")
JWT_SECRET = "test-only-secret-that-is-at-least-thirty-two-bytes"


class ApprovedOrchestrator:
    def __init__(self) -> None:
        self.calls = 0

    def run(self, _request) -> TutorWorkflowResult:
        self.calls += 1
        return TutorWorkflowResult(
            status=TutorWorkflowStatus.APPROVED_RESPONSE,
            safe_message="The response passed verification.",
            response_text="Try splitting the whole into equal parts first.",
            confirmed_skill_id="MAT-FRC",
            assistance_level=AssistanceLevel.CONCEPTUAL_HINT,
            controller_reason_codes=(DecisionReasonCode.FIRST_ATTEMPT,),
            generation_status=GenerationStatus.DRAFT_GENERATED,
            generation_provider_name="test-production-provider",
            verification_outcome=VerificationOutcome.PASS,
            verification_simulated=False,
            execution_origin=ContextEvidenceOrigin.REAL,
        )


@pytest.fixture
def db() -> Session:
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)
    with Session(engine, expire_on_commit=False) as session:
        session.add_all(
            [
                LearnerModel(id=LEARNER_ID, grade=5, preferred_language="en"),
                LearnerModel(id=OTHER_LEARNER_ID, grade=5, preferred_language="en"),
            ]
        )
        session.commit()
        yield session


def _principal(role: PrincipalRole, *, learner_id: UUID | None = None) -> AuthenticatedPrincipal:
    return AuthenticatedPrincipal(principal_id=uuid4(), role=role, learner_id=learner_id)


def _service(db: Session, orchestrator: ApprovedOrchestrator) -> ProductionTutorService:
    return ProductionTutorService(db, lambda: orchestrator)


def _segment(value: object) -> str:
    raw = json.dumps(value, separators=(",", ":")).encode()
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode()


def _token(claims: dict[str, object], *, secret: str = JWT_SECRET) -> str:
    header = _segment({"alg": "HS256", "typ": "JWT"})
    payload = _segment(claims)
    signature = hmac.new(secret.encode(), f"{header}.{payload}".encode(), hashlib.sha256).digest()
    return f"{header}.{payload}.{base64.urlsafe_b64encode(signature).rstrip(b'=').decode()}"


def _settings() -> Settings:
    return Settings(
        database_url="sqlite://",
        tutor_api_mode="production",
        tutor_auth_jwt_secret=SecretStr(JWT_SECRET),
        tutor_auth_jwt_issuer="https://identity.test",
        tutor_auth_jwt_audience="mindbridge-api",
    )


def test_signed_learner_identity_is_derived_from_token() -> None:
    now = datetime.now(UTC)
    principal_id = uuid4()
    token = _token(
        {
            "sub": str(principal_id),
            "role": "learner",
            "learner_id": str(LEARNER_ID),
            "iss": "https://identity.test",
            "aud": "mindbridge-api",
            "iat": now.timestamp(),
            "exp": (now + timedelta(minutes=5)).timestamp(),
        }
    )

    principal = decode_tutor_access_token(token, _settings(), now=now)

    assert principal == AuthenticatedPrincipal(
        principal_id=principal_id,
        role=PrincipalRole.LEARNER,
        learner_id=LEARNER_ID,
    )


def test_token_rejects_tampering_and_non_learner_learner_claim() -> None:
    now = datetime.now(UTC)
    common = {
        "sub": str(uuid4()),
        "iss": "https://identity.test",
        "aud": "mindbridge-api",
        "iat": now.timestamp(),
        "exp": (now + timedelta(minutes=5)).timestamp(),
    }
    with pytest.raises(AuthTokenError):
        decode_tutor_access_token(
            f"{_token({**common, 'role': 'learner', 'learner_id': str(LEARNER_ID)})}x",
            _settings(),
            now=now,
        )
    with pytest.raises(AuthTokenError):
        decode_tutor_access_token(
            _token({**common, "role": "parent", "learner_id": str(LEARNER_ID)}),
            _settings(),
            now=now,
        )


def test_learner_cannot_select_another_learner(db: Session) -> None:
    learner = _principal(PrincipalRole.LEARNER, learner_id=LEARNER_ID)

    with pytest.raises(ProductionTutorError, match="LEARNER_NOT_FOUND"):
        _service(db, ApprovedOrchestrator()).start_session(
            learner,
            requested_learner_id=OTHER_LEARNER_ID,
            idempotency_key="session-1",
        )


def test_administrator_has_explicit_cross_learner_access(db: Session) -> None:
    administrator = _principal(PrincipalRole.ADMINISTRATOR)

    created = _service(db, ApprovedOrchestrator()).start_session(
        administrator,
        requested_learner_id=LEARNER_ID,
        idempotency_key="administrator-session",
    )

    assert created.learner_id == LEARNER_ID


@pytest.mark.parametrize("role", [PrincipalRole.PARENT, PrincipalRole.TEACHER])
def test_delegated_roles_require_matching_active_grant(db: Session, role: PrincipalRole) -> None:
    adult = _principal(role)
    service = _service(db, ApprovedOrchestrator())
    with pytest.raises(ProductionTutorError, match="LEARNER_NOT_FOUND"):
        service.start_session(
            adult,
            requested_learner_id=LEARNER_ID,
            idempotency_key="without-grant",
        )
    db.add(
        TutorLearnerAccessGrantModel(
            principal_id=adult.principal_id,
            learner_id=LEARNER_ID,
            role=role.value,
            active=True,
            granted_by=uuid4(),
        )
    )
    db.commit()

    created = service.start_session(
        adult,
        requested_learner_id=LEARNER_ID,
        idempotency_key="with-grant",
    )

    assert created.learner_id == LEARNER_ID


def test_session_and_message_idempotency_and_delivery_history(db: Session) -> None:
    learner = _principal(PrincipalRole.LEARNER, learner_id=LEARNER_ID)
    orchestrator = ApprovedOrchestrator()
    service = _service(db, orchestrator)
    first = service.start_session(
        learner,
        requested_learner_id=None,
        idempotency_key="start-once",
    )
    replay = service.start_session(
        learner,
        requested_learner_id=None,
        idempotency_key="start-once",
    )
    assert replay == first

    message = service.send_message(
        learner,
        first.session_id,
        student_message="Help me understand fractions.",
        response_language="en",
        active_skill_id=None,
        idempotency_key="message-once",
    )
    replayed_message = service.send_message(
        learner,
        first.session_id,
        student_message="Help me understand fractions.",
        response_language="en",
        active_skill_id=None,
        idempotency_key="message-once",
    )

    assert replayed_message == message
    assert orchestrator.calls == 1
    assert message.result.status is TutorWorkflowStatus.APPROVED_RESPONSE
    assert db.scalar(select(ProductionTutorMessageModel)).state == "COMPLETED"
    event_types = set(db.scalars(select(TutorInteractionEventModel.event_type)).all())
    assert TutorHistoryEventType.RESPONSE_DELIVERED.value in event_types

    with pytest.raises(ProductionTutorError, match="IDEMPOTENCY_KEY_CONFLICT"):
        service.send_message(
            learner,
            first.session_id,
            student_message="A different request.",
            response_language="en",
            active_skill_id=None,
            idempotency_key="message-once",
        )


def test_database_rate_limit_is_shared_and_fail_closed(db: Session) -> None:
    principal_id = uuid4()
    current = datetime.now(UTC)
    first = SqlAlchemyTutorRateLimiter(db)
    second = SqlAlchemyTutorRateLimiter(db)
    first.check(
        principal_id=principal_id,
        action="message",
        limit=2,
        window_seconds=60,
        now=current,
    )
    second.check(
        principal_id=principal_id,
        action="message",
        limit=2,
        window_seconds=60,
        now=current,
    )

    with pytest.raises(ProductionTutorError, match="RATE_LIMITED"):
        first.check(
            principal_id=principal_id,
            action="message",
            limit=2,
            window_seconds=60,
            now=current,
        )
