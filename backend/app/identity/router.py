from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy.orm import Session

from app.config import Settings, get_settings
from app.identity.schemas import (
    AccountRead,
    ChildCreate,
    ChildRead,
    ChildSelect,
    RefreshRequest,
    SignIn,
    SignUp,
    TokenResponse,
)
from app.identity.service import IdentityError, IdentityService, Tokens
from app.shared.auth import (
    AuthConfigurationError,
    AuthenticatedPrincipal,
    PrincipalRole,
    require_principal,
)
from app.shared.database.session import get_db

router = APIRouter(prefix="/auth", tags=["auth"])


def get_service(
    session: Annotated[Session, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> IdentityService:
    return IdentityService(session, settings)


Service = Annotated[IdentityService, Depends(get_service)]
Principal = Annotated[AuthenticatedPrincipal, Depends(require_principal)]


def _answer(call):
    try:
        return call()
    except IdentityError as error:
        raise HTTPException(error.status, detail={"code": error.code}) from error
    except AuthConfigurationError as error:
        raise HTTPException(503, detail={"code": "AUTH_NOT_CONFIGURED"}) from error


def _tokens(tokens: Tokens) -> TokenResponse:
    return TokenResponse(
        access_token=tokens.access_token,
        refresh_token=tokens.refresh_token,
        expires_in=tokens.expires_in,
        role=tokens.role,
        account_id=tokens.account_id,
        learner_id=tokens.learner_id,
    )


def _parent(principal: AuthenticatedPrincipal) -> UUID:
    if principal.role is PrincipalRole.LEARNER:
        raise HTTPException(status.HTTP_403_FORBIDDEN, detail={"code": "PARENT_ONLY"})
    return principal.principal_id


@router.post("/sign-up", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def sign_up(body: SignUp, service: Service) -> TokenResponse:
    return _answer(lambda: _tokens(service.sign_up(body.login, body.password, body.display_name)))


@router.post("/sign-in", response_model=TokenResponse)
def sign_in(body: SignIn, service: Service) -> TokenResponse:
    return _answer(lambda: _tokens(service.sign_in(body.login, body.password)))


@router.post("/refresh", response_model=TokenResponse)
def refresh(body: RefreshRequest, service: Service) -> TokenResponse:
    return _answer(lambda: _tokens(service.refresh(body.refresh_token)))


@router.post("/sign-out", status_code=status.HTTP_204_NO_CONTENT)
def sign_out(body: RefreshRequest, service: Service) -> Response:
    service.sign_out(body.refresh_token)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/me", response_model=AccountRead)
def me(principal: Principal, service: Service) -> AccountRead:
    account = _answer(lambda: service.account(principal.principal_id))
    return AccountRead(
        id=account.id, login=account.login, role=account.role, display_name=account.display_name
    )


@router.get("/children", response_model=list[ChildRead])
def list_children(principal: Principal, service: Service) -> list[ChildRead]:
    account_id = _parent(principal)
    return [ChildRead.model_validate(child, from_attributes=True) for child in service.children(account_id)]


@router.post("/children", response_model=ChildRead, status_code=status.HTTP_201_CREATED)
def add_child(body: ChildCreate, principal: Principal, service: Service) -> ChildRead:
    account_id = _parent(principal)
    child = _answer(
        lambda: service.add_child(
            account_id, body.display_name, body.grade, body.preferred_language, body.pin
        )
    )
    return ChildRead.model_validate(child, from_attributes=True)


@router.post("/children/{learner_id}/select", response_model=TokenResponse)
def select_child(
    learner_id: UUID, body: ChildSelect, principal: Principal, service: Service
) -> TokenResponse:
    account_id = _parent(principal)
    return _answer(lambda: _tokens(service.select_child(account_id, learner_id, body.pin)))
