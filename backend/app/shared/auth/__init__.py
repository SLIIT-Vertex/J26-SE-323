"""Shared authenticated-principal boundary."""

from app.shared.auth.jwt import (
    AuthConfigurationError,
    AuthenticatedPrincipal,
    AuthTokenError,
    PrincipalRole,
    decode_access_token,
    decode_tutor_access_token,
    issue_access_token,
    require_principal,
    require_tutor_principal,
)

__all__ = [
    "AuthConfigurationError",
    "AuthTokenError",
    "AuthenticatedPrincipal",
    "PrincipalRole",
    "decode_access_token",
    "decode_tutor_access_token",
    "issue_access_token",
    "require_principal",
    "require_tutor_principal",
]
