from collections.abc import Callable
from datetime import timedelta
from functools import lru_cache
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Body, Depends, Header, HTTPException, Request, Response, status
from sqlalchemy.orm import Session

from app.adaptive_tutor.api.contracts import (
    DemoHistoryResponse,
    DemoInteractionResponse,
    DemoScenarioRead,
    ProductionTutorMessageRequest,
    ProductionTutorMessageResponse,
    ProductionTutorSessionResponse,
    ResearchAttemptRequest,
    ResearchAuthorizationResponse,
    ResearchInteractionResponse,
    ResearchQuestionRequest,
    StartDemoSessionRequest,
    StartDemoSessionResponse,
    StartProductionTutorSessionRequest,
    StartResearchSessionRequest,
    StartResearchSessionResponse,
    SubmitDemoQuestionRequest,
    TutorApiRequest,
    TutorApiResponse,
)
from app.adaptive_tutor.application.orchestration import (
    SYNTHETIC_DEMO_NOTICE,
    TutorOrchestrator,
)
from app.adaptive_tutor.infrastructure.demo_sessions import (
    SCENARIOS,
    DemoSessionError,
    SyntheticDemoSessionStore,
    demo_access_allowed,
)
from app.adaptive_tutor.infrastructure.local_research import (
    build_local_research_tutor_service,
)
from app.adaptive_tutor.infrastructure.production_composition import (
    build_configured_production_tutor_orchestrator,
    validate_production_tutor_settings,
)
from app.adaptive_tutor.infrastructure.production_service import (
    ProductionTutorError,
    ProductionTutorService,
    SqlAlchemyTutorRateLimiter,
)
from app.adaptive_tutor.infrastructure.research_sessions import (
    ResearchSessionError,
    ResearchTutorService,
)
from app.adaptive_tutor.infrastructure.synthetic_orchestration import (
    UnknownSyntheticLearnerError,
    build_synthetic_tutor_orchestrator,
)
from app.config import Settings, get_settings
from app.shared.auth import AuthenticatedPrincipal, require_tutor_principal
from app.shared.database.session import SessionLocal, get_db

TutorOrchestratorFactory = Callable[[UUID], TutorOrchestrator]
ProductionTutorOrchestratorFactory = Callable[[], TutorOrchestrator]

router = APIRouter(prefix="/adaptive-tutor", tags=["adaptive-tutor"])


def get_tutor_orchestrator_factory() -> TutorOrchestratorFactory:
    return build_synthetic_tutor_orchestrator


@lru_cache
def _demo_store(minutes: int) -> SyntheticDemoSessionStore:
    return SyntheticDemoSessionStore(lifetime=timedelta(minutes=minutes))


def get_demo_session_store(
    settings: Annotated[Settings, Depends(get_settings)],
) -> SyntheticDemoSessionStore:
    return _demo_store(settings.tutor_demo_session_minutes)


@lru_cache
def _local_research_service() -> ResearchTutorService:
    # ponytail: a single-process research service is enough until sessions become durable.
    return build_local_research_tutor_service(get_settings(), SessionLocal())


def get_research_tutor_service(
    settings: Annotated[Settings, Depends(get_settings)],
) -> ResearchTutorService | None:
    """Resolve the live composition only behind the explicit local opt-in."""

    if (
        settings.tutor_api_mode != "research-local"
        or not settings.tutor_research_composition_enabled
    ):
        return None
    try:
        return _local_research_service()
    except Exception:  # noqa: BLE001 - configuration/provider details stay server-side
        return None


def get_production_tutor_orchestrator_factory(
    settings: Annotated[Settings, Depends(get_settings)],
    db: Annotated[Session, Depends(get_db)],
) -> ProductionTutorOrchestratorFactory:
    try:
        validate_production_tutor_settings(settings)
    except ValueError as error:
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={"code": "TUTOR_PRODUCTION_NOT_CONFIGURED"},
        ) from error
    return lambda: build_configured_production_tutor_orchestrator(settings, db)


def get_production_tutor_service(
    settings: Annotated[Settings, Depends(get_settings)],
    db: Annotated[Session, Depends(get_db)],
    orchestrator_factory: Annotated[
        ProductionTutorOrchestratorFactory,
        Depends(get_production_tutor_orchestrator_factory),
    ],
) -> ProductionTutorService:
    return ProductionTutorService(
        db,
        orchestrator_factory,
        session_lifetime=timedelta(minutes=settings.tutor_production_session_minutes),
    )


def get_production_tutor_rate_limiter(
    db: Annotated[Session, Depends(get_db)],
) -> SqlAlchemyTutorRateLimiter:
    return SqlAlchemyTutorRateLimiter(db)


def _idempotency_key(
    value: Annotated[str | None, Header(alias="Idempotency-Key")] = None,
) -> str:
    if value is None or not value.strip() or len(value) > 128:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            detail={"code": "IDEMPOTENCY_KEY_REQUIRED"},
        )
    return value.strip()


def _production_error(error: ProductionTutorError) -> HTTPException:
    headers = {"Retry-After": "60"} if error.http_status == 429 else None
    return HTTPException(
        error.http_status,
        detail={"code": error.code},
        headers=headers,
    )


def _require_demo_access(settings: Settings, supplied_key: str | None) -> None:
    if settings.tutor_api_mode == "disabled":
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Adaptive Tutor API is disabled.",
        )
    if settings.tutor_api_mode != "synthetic-demo":
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Adaptive Tutor synthetic demo is disabled.",
        )
    if not demo_access_allowed(settings.tutor_demo_access_key, supplied_key):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Synthetic demo access denied.",
        )


def _session_token(value: str | None) -> str:
    if not value:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Tutor session authorization required.",
        )
    return value


def _session_error(error: DemoSessionError) -> HTTPException:
    return HTTPException(
        status_code=status.HTTP_404_NOT_FOUND,
        detail="Synthetic Tutor session not found or expired.",
    )


def _require_research_access(
    settings: Settings,
    supplied_key: str | None,
    client_host: str | None,
) -> UUID:
    if settings.tutor_api_mode != "research-local":
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Research Tutor is disabled.")
    if client_host not in {"127.0.0.1", "::1", "testclient"}:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Research Tutor is local-only.")
    if not demo_access_allowed(settings.tutor_research_access_key, supplied_key):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Researcher access denied.")
    try:
        return UUID(settings.tutor_researcher_id)
    except ValueError as error:
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE,
            "Researcher identity is not configured.",
        ) from error


def _research_session_error(error: ResearchSessionError) -> HTTPException:
    return HTTPException(
        status.HTTP_404_NOT_FOUND,
        "Research Tutor session or interaction not found or expired.",
    )


@router.post(
    "/responses",
    response_model=TutorApiResponse,
    response_model_exclude_none=True,
    summary="Run the safely restricted Adaptive Tutor workflow",
    description=(
        "Runs only when TUTOR_API_MODE=synthetic-demo. Synthetic verification never "
        "authorizes delivery and generated drafts remain hidden."
    ),
    responses={
        status.HTTP_404_NOT_FOUND: {"description": "Unknown controlled synthetic learner"},
        status.HTTP_422_UNPROCESSABLE_CONTENT: {"description": "Malformed request"},
        status.HTTP_500_INTERNAL_SERVER_ERROR: {"description": "Sanitized workflow failure"},
        status.HTTP_503_SERVICE_UNAVAILABLE: {"description": "Adaptive Tutor API disabled"},
    },
)
def create_tutor_response(
    request: Annotated[
        TutorApiRequest,
        Body(
            openapi_examples={
                "synthetic-l0": {
                    "summary": "Controlled synthetic L0 fixture",
                    "value": {
                        "learner_id": "00000000-0000-4000-8000-000000000001",
                        "student_message": "Help me understand this fractions problem.",
                        "response_language": "en",
                        "conversation_context": [],
                    },
                },
                "synthetic-ambiguous": {
                    "summary": "Controlled ambiguous mapping fixture",
                    "value": {
                        "learner_id": "00000000-0000-4000-8000-000000000001",
                        "student_message": "Can you help me?",
                        "response_language": "en",
                    },
                },
            }
        ),
    ],
    settings: Annotated[Settings, Depends(get_settings)],
    orchestrator_factory: Annotated[
        TutorOrchestratorFactory,
        Depends(get_tutor_orchestrator_factory),
    ],
    demo_access_key: Annotated[str | None, Header(alias="X-Tutor-Demo-Key")] = None,
) -> TutorApiResponse:
    _require_demo_access(settings, demo_access_key)

    try:
        orchestrator = orchestrator_factory(request.learner_id)
    except UnknownSyntheticLearnerError as error:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Synthetic learner fixture not found.",
        ) from error
    except Exception as error:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Adaptive Tutor workflow could not be initialized safely.",
        ) from error

    try:
        result = orchestrator.run(request.to_workflow_request())
        return TutorApiResponse.from_workflow_result(result)
    except Exception as error:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Adaptive Tutor workflow failed safely.",
        ) from error


@router.post(
    "/sessions",
    response_model=ProductionTutorSessionResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Start an authenticated production Tutor session",
)
def start_production_tutor_session(
    request: StartProductionTutorSessionRequest,
    settings: Annotated[Settings, Depends(get_settings)],
    principal: Annotated[AuthenticatedPrincipal, Depends(require_tutor_principal)],
    service: Annotated[ProductionTutorService, Depends(get_production_tutor_service)],
    limiter: Annotated[SqlAlchemyTutorRateLimiter, Depends(get_production_tutor_rate_limiter)],
    idempotency_key: Annotated[str, Depends(_idempotency_key)],
) -> ProductionTutorSessionResponse:
    try:
        limiter.check(
            principal_id=principal.principal_id,
            action="start-session",
            limit=settings.tutor_production_session_rate_limit,
            window_seconds=settings.tutor_production_session_rate_window_seconds,
        )
        created = service.start_session(
            principal,
            requested_learner_id=request.learner_id,
            idempotency_key=idempotency_key,
        )
    except ProductionTutorError as error:
        raise _production_error(error) from error
    return ProductionTutorSessionResponse.from_session(created)


@router.post(
    "/sessions/{session_id}/messages",
    response_model=ProductionTutorMessageResponse,
    response_model_exclude_none=True,
    summary="Send an authenticated learner message to the production Tutor",
)
def send_production_tutor_message(
    session_id: UUID,
    request: ProductionTutorMessageRequest,
    settings: Annotated[Settings, Depends(get_settings)],
    principal: Annotated[AuthenticatedPrincipal, Depends(require_tutor_principal)],
    service: Annotated[ProductionTutorService, Depends(get_production_tutor_service)],
    limiter: Annotated[SqlAlchemyTutorRateLimiter, Depends(get_production_tutor_rate_limiter)],
    idempotency_key: Annotated[str, Depends(_idempotency_key)],
) -> ProductionTutorMessageResponse:
    try:
        limiter.check(
            principal_id=principal.principal_id,
            action="send-message",
            limit=settings.tutor_production_message_rate_limit,
            window_seconds=settings.tutor_production_message_rate_window_seconds,
        )
        message = service.send_message(
            principal,
            session_id,
            student_message=request.student_message,
            response_language=request.response_language,
            active_skill_id=request.active_skill_id,
            idempotency_key=idempotency_key,
        )
    except ProductionTutorError as error:
        raise _production_error(error) from error
    return ProductionTutorMessageResponse.from_message(message)


@router.delete(
    "/sessions/{session_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Close an authenticated production Tutor session",
)
def close_production_tutor_session(
    session_id: UUID,
    principal: Annotated[AuthenticatedPrincipal, Depends(require_tutor_principal)],
    service: Annotated[ProductionTutorService, Depends(get_production_tutor_service)],
) -> Response:
    try:
        service.close_session(principal, session_id)
    except ProductionTutorError as error:
        raise _production_error(error) from error
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/demo/scenarios", response_model=tuple[DemoScenarioRead, ...])
def list_demo_scenarios(
    settings: Annotated[Settings, Depends(get_settings)],
    demo_access_key: Annotated[str | None, Header(alias="X-Tutor-Demo-Key")] = None,
) -> tuple[DemoScenarioRead, ...]:
    _require_demo_access(settings, demo_access_key)
    return tuple(DemoScenarioRead.from_scenario(item) for item in SCENARIOS)


@router.post("/demo/sessions", response_model=StartDemoSessionResponse, status_code=201)
def start_demo_session(
    request: StartDemoSessionRequest,
    settings: Annotated[Settings, Depends(get_settings)],
    store: Annotated[SyntheticDemoSessionStore, Depends(get_demo_session_store)],
    demo_access_key: Annotated[str | None, Header(alias="X-Tutor-Demo-Key")] = None,
) -> StartDemoSessionResponse:
    _require_demo_access(settings, demo_access_key)
    session, token = store.start(request.scenario_id)
    return StartDemoSessionResponse.from_session(session, token, SYNTHETIC_DEMO_NOTICE)


@router.post(
    "/demo/sessions/{session_id}/questions",
    response_model=DemoInteractionResponse,
    response_model_exclude_none=True,
)
def submit_demo_question(
    session_id: UUID,
    request: SubmitDemoQuestionRequest,
    settings: Annotated[Settings, Depends(get_settings)],
    store: Annotated[SyntheticDemoSessionStore, Depends(get_demo_session_store)],
    demo_access_key: Annotated[str | None, Header(alias="X-Tutor-Demo-Key")] = None,
    session_token: Annotated[str | None, Header(alias="X-Tutor-Session-Token")] = None,
) -> DemoInteractionResponse:
    _require_demo_access(settings, demo_access_key)
    token = _session_token(session_token)
    try:
        interaction = store.submit(
            session_id,
            token,
            student_message=request.student_message,
            response_language=request.response_language,
        )
        session = store.get(session_id, token)
    except DemoSessionError as error:
        raise _session_error(error) from error
    return DemoInteractionResponse.from_interaction(session, interaction)


@router.get(
    "/demo/sessions/{session_id}/history",
    response_model=DemoHistoryResponse,
    response_model_exclude_none=True,
)
def get_demo_history(
    session_id: UUID,
    settings: Annotated[Settings, Depends(get_settings)],
    store: Annotated[SyntheticDemoSessionStore, Depends(get_demo_session_store)],
    demo_access_key: Annotated[str | None, Header(alias="X-Tutor-Demo-Key")] = None,
    session_token: Annotated[str | None, Header(alias="X-Tutor-Session-Token")] = None,
) -> DemoHistoryResponse:
    _require_demo_access(settings, demo_access_key)
    token = _session_token(session_token)
    try:
        session = store.get(session_id, token)
        history = store.history(session_id, token)
    except DemoSessionError as error:
        raise _session_error(error) from error
    return DemoHistoryResponse(
        interactions=tuple(
            DemoInteractionResponse.from_interaction(session, item) for item in history
        )
    )


@router.delete("/demo/sessions/{session_id}", status_code=204)
def end_demo_session(
    session_id: UUID,
    settings: Annotated[Settings, Depends(get_settings)],
    store: Annotated[SyntheticDemoSessionStore, Depends(get_demo_session_store)],
    demo_access_key: Annotated[str | None, Header(alias="X-Tutor-Demo-Key")] = None,
    session_token: Annotated[str | None, Header(alias="X-Tutor-Session-Token")] = None,
) -> Response:
    _require_demo_access(settings, demo_access_key)
    try:
        store.end(session_id, _session_token(session_token))
    except DemoSessionError as error:
        raise _session_error(error) from error
    return Response(status_code=204)


@router.post("/research/sessions", response_model=StartResearchSessionResponse, status_code=201)
def start_research_session(
    request: StartResearchSessionRequest,
    http_request: Request,
    settings: Annotated[Settings, Depends(get_settings)],
    service: Annotated[ResearchTutorService | None, Depends(get_research_tutor_service)],
    research_key: Annotated[str | None, Header(alias="X-Tutor-Research-Key")] = None,
) -> StartResearchSessionResponse:
    researcher_id = _require_research_access(settings, research_key, http_request.client.host)
    if service is None:
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE,
            "Reviewed research provider composition is not configured.",
        )
    try:
        session, token = service.start(
            researcher_id=researcher_id,
            learner_id=request.learner_id,
        )
    except ResearchSessionError as error:
        raise _research_session_error(error) from error
    return StartResearchSessionResponse.from_session(session, token)


@router.get("/research/status", response_model=ResearchAuthorizationResponse)
def research_status(
    http_request: Request,
    settings: Annotated[Settings, Depends(get_settings)],
    service: Annotated[ResearchTutorService | None, Depends(get_research_tutor_service)],
    research_key: Annotated[str | None, Header(alias="X-Tutor-Research-Key")] = None,
) -> ResearchAuthorizationResponse:
    _require_research_access(settings, research_key, http_request.client.host)
    if service is None:
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE,
            "Reviewed research provider composition is not configured.",
        )
    return ResearchAuthorizationResponse(severity_policy_versions=service.severity_policy_versions)


@router.post(
    "/research/sessions/{session_id}/questions",
    response_model=ResearchInteractionResponse,
    response_model_exclude_none=True,
)
def ask_research_question(
    session_id: UUID,
    request: ResearchQuestionRequest,
    http_request: Request,
    settings: Annotated[Settings, Depends(get_settings)],
    service: Annotated[ResearchTutorService | None, Depends(get_research_tutor_service)],
    research_key: Annotated[str | None, Header(alias="X-Tutor-Research-Key")] = None,
    session_token: Annotated[str | None, Header(alias="X-Tutor-Research-Session")] = None,
) -> ResearchInteractionResponse:
    _require_research_access(settings, research_key, http_request.client.host)
    if service is None:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Research Tutor is unavailable.")
    try:
        turn = service.ask(
            session_id,
            _session_token(session_token),
            question=request.student_message,
            language=request.response_language,
        )
    except ResearchSessionError as error:
        raise _research_session_error(error) from error
    except PermissionError as error:
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, str(error)) from error
    except Exception as error:
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE,
            "Research Tutor dependencies are unavailable.",
        ) from error
    return ResearchInteractionResponse.from_turn(session_id, turn)


@router.post(
    "/research/sessions/{session_id}/interactions/{interaction_id}/attempts",
    response_model=ResearchInteractionResponse,
    response_model_exclude_none=True,
)
def submit_research_attempt(
    session_id: UUID,
    interaction_id: UUID,
    request: ResearchAttemptRequest,
    http_request: Request,
    settings: Annotated[Settings, Depends(get_settings)],
    service: Annotated[ResearchTutorService | None, Depends(get_research_tutor_service)],
    research_key: Annotated[str | None, Header(alias="X-Tutor-Research-Key")] = None,
    session_token: Annotated[str | None, Header(alias="X-Tutor-Research-Session")] = None,
) -> ResearchInteractionResponse:
    _require_research_access(settings, research_key, http_request.client.host)
    if service is None:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Research Tutor is unavailable.")
    try:
        turn = service.submit_attempt(
            session_id,
            _session_token(session_token),
            interaction_id,
            request.to_annotation(),
        )
    except ResearchSessionError as error:
        raise _research_session_error(error) from error
    except PermissionError as error:
        raise HTTPException(status.HTTP_409_CONFLICT, str(error)) from error
    except ValueError as error:
        raise HTTPException(status.HTTP_409_CONFLICT, str(error)) from error
    except Exception as error:
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE,
            "Research assessment dependencies are unavailable.",
        ) from error
    return ResearchInteractionResponse.from_turn(session_id, turn)


@router.delete("/research/sessions/{session_id}", status_code=204)
def end_research_session(
    session_id: UUID,
    http_request: Request,
    settings: Annotated[Settings, Depends(get_settings)],
    service: Annotated[ResearchTutorService | None, Depends(get_research_tutor_service)],
    research_key: Annotated[str | None, Header(alias="X-Tutor-Research-Key")] = None,
    session_token: Annotated[str | None, Header(alias="X-Tutor-Research-Session")] = None,
) -> Response:
    _require_research_access(settings, research_key, http_request.client.host)
    if service is None:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Research Tutor is unavailable.")
    try:
        service.end(session_id, _session_token(session_token))
    except ResearchSessionError as error:
        raise _research_session_error(error) from error
    return Response(status_code=204)
