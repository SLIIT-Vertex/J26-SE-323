"""Shared authenticated-principal boundary."""

from app.shared.auth.jwt import (
    AuthConfigurationError,
    AuthenticatedPrincipal,
    AuthTokenError,
    PrincipalRole,
    decode_tutor_access_token,
    require_tutor_principal,
)

__all__ = [
    "AuthConfigurationError",
    "AuthTokenError",
    "AuthenticatedPrincipal",
    "PrincipalRole",
    "decode_tutor_access_token",
    "require_tutor_principal",
]
