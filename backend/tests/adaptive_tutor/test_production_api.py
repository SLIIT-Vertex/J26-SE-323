import base64
import hashlib
import hmac
import json
from collections.abc import Generator
from datetime import UTC, datetime, timedelta
from uuid import UUID

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from pydantic import SecretStr
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

from app.adaptive_tutor.api.router import (
    get_production_tutor_orchestrator_factory,
    router,
)
from app.adaptive_tutor.application.context_assembly import ContextEvidenceOrigin
from app.adaptive_tutor.application.orchestration import TutorWorkflowResult, TutorWorkflowStatus
from app.config import Settings, get_settings
from app.shared.database.base import Base
from app.shared.database.session import get_db
from app.shared.learner.model import LearnerModel

LEARNER_ID = UUID("00000000-0000-4000-8000-000000000211")
PRINCIPAL_ID = UUID("00000000-0000-4000-8000-000000000212")
JWT_SECRET = "test-only-secret-that-is-at-least-thirty-two-bytes"


class SafeOrchestrator:
    def run(self, _request) -> TutorWorkflowResult:
        return TutorWorkflowResult(
            status=TutorWorkflowStatus.NO_SUPPORTED_SKILL,
            safe_message="No supported curriculum skill could be confirmed.",
            execution_origin=ContextEvidenceOrigin.REAL,
        )


def _segment(value: object) -> str:
    raw = json.dumps(value, separators=(",", ":")).encode()
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode()


def _learner_token() -> str:
    now = datetime.now(UTC)
    header = _segment({"alg": "HS256", "typ": "JWT"})
    payload = _segment(
        {
            "sub": str(PRINCIPAL_ID),
            "role": "learner",
            "learner_id": str(LEARNER_ID),
            "iss": "https://identity.test",
            "aud": "mindbridge-api",
            "iat": now.timestamp(),
            "exp": (now + timedelta(minutes=5)).timestamp(),
        }
    )
    signature = hmac.new(
        JWT_SECRET.encode(), f"{header}.{payload}".encode(), hashlib.sha256
    ).digest()
    encoded = base64.urlsafe_b64encode(signature).rstrip(b"=").decode()
    return f"{header}.{payload}.{encoded}"


@pytest.fixture
def api() -> Generator[TestClient]:
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(engine)
    with Session(engine) as db:
        db.add(LearnerModel(id=LEARNER_ID, grade=5, preferred_language="en"))
        db.commit()

    settings = Settings(
        database_url="sqlite://",
        tutor_api_mode="production",
        tutor_auth_jwt_secret=SecretStr(JWT_SECRET),
        tutor_auth_jwt_issuer="https://identity.test",
        tutor_auth_jwt_audience="mindbridge-api",
    )
    application = FastAPI()
    application.include_router(router, prefix="/api/v1")

    def override_db() -> Generator[Session]:
        with Session(engine, expire_on_commit=False) as db:
            yield db

    application.dependency_overrides[get_db] = override_db
    application.dependency_overrides[get_settings] = lambda: settings
    application.dependency_overrides[get_production_tutor_orchestrator_factory] = lambda: (
        lambda: SafeOrchestrator()
    )
    with TestClient(application) as client:
        yield client


def test_production_routes_require_bearer_authentication(api: TestClient) -> None:
    response = api.post(
        "/api/v1/adaptive-tutor/sessions",
        json={},
        headers={"Idempotency-Key": "start-unauthenticated"},
    )

    assert response.status_code == 401
    assert response.json()["detail"]["code"] == "AUTHENTICATION_REQUIRED"


def test_authenticated_session_and_idempotent_message(api: TestClient) -> None:
    headers = {
        "Authorization": f"Bearer {_learner_token()}",
        "Idempotency-Key": "start-authenticated",
    }
    started = api.post("/api/v1/adaptive-tutor/sessions", json={}, headers=headers)
    assert started.status_code == 201
    assert started.json()["learner_id"] == str(LEARNER_ID)

    session_id = started.json()["session_id"]
    message_headers = {
        "Authorization": headers["Authorization"],
        "Idempotency-Key": "message-authenticated",
    }
    first = api.post(
        f"/api/v1/adaptive-tutor/sessions/{session_id}/messages",
        json={"student_message": "Can you help me?", "response_language": "en"},
        headers=message_headers,
    )
    replay = api.post(
        f"/api/v1/adaptive-tutor/sessions/{session_id}/messages",
        json={"student_message": "Can you help me?", "response_language": "en"},
        headers=message_headers,
    )

    assert first.status_code == 200
    assert replay.status_code == 200
    assert replay.json() == first.json()
    assert first.json()["delivery_authorized"] is False
    assert "response_text" not in first.json()


def test_research_key_cannot_open_a_production_session(api: TestClient) -> None:
    response = api.post(
        "/api/v1/adaptive-tutor/sessions",
        json={},
        headers={
            "X-Tutor-Research-Key": "research-is-not-production-auth",
            "Idempotency-Key": "research-key-rejected",
        },
    )

    assert response.status_code == 401


def test_research_routes_are_disabled_in_production_mode(api: TestClient) -> None:
    response = api.get(
        "/api/v1/adaptive-tutor/research/status",
        headers={"X-Tutor-Research-Key": "anything"},
    )

    assert response.status_code == 503
