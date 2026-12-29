"""For other modules: check that the signed-in person may see a learner's data.

    from app.identity.access import require_learner_access
    def get_mastery(learner_id: UUID, _: Annotated[None, Depends(require_learner_access)]): ...

A child may see only their own data; a parent only their own children; teachers and
administrators everything.
"""

from typing import Annotated
from uuid import UUID

from fastapi import Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.config import Settings, get_settings
from app.identity.service import IdentityService
from app.shared.auth import AuthenticatedPrincipal, PrincipalRole, require_principal
from app.shared.database.session import get_db


def may_access(principal: AuthenticatedPrincipal, learner_id: UUID, service: IdentityService) -> bool:
    if principal.role is PrincipalRole.LEARNER:
        return principal.learner_id == learner_id
    if principal.role is PrincipalRole.PARENT:
        return service.owns(principal.principal_id, learner_id)
    return True


def require_learner_access(
    learner_id: UUID,
    principal: Annotated[AuthenticatedPrincipal, Depends(require_principal)],
    session: Annotated[Session, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> AuthenticatedPrincipal:
    if not may_access(principal, learner_id, IdentityService(session, settings)):
        raise HTTPException(status.HTTP_403_FORBIDDEN, detail={"code": "NOT_YOUR_LEARNER"})
    return principal
