"""Fail-closed JWT verification for child-facing API requests.

The deployment identity service owns login and token issuance.  MindBridge accepts
only HS256 bearer access tokens with an explicit issuer, audience, expiry and role.
No development header can create an authenticated principal here.
"""

import base64
import hashlib
import hmac
import json
import math
from dataclasses import dataclass
from datetime import UTC, datetime
from enum import StrEnum
from typing import Annotated, Any
from uuid import UUID

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.config import Settings, get_settings


class PrincipalRole(StrEnum):
    LEARNER = "learner"
    PARENT = "parent"
    TEACHER = "teacher"
    ADMINISTRATOR = "administrator"


@dataclass(frozen=True, slots=True)
class AuthenticatedPrincipal:
    principal_id: UUID
    role: PrincipalRole
    learner_id: UUID | None = None


class AuthConfigurationError(RuntimeError):
    pass


class AuthTokenError(ValueError):
    pass


_bearer = HTTPBearer(auto_error=False)


def _decode_segment(value: str) -> bytes:
    try:
        padding = "=" * (-len(value) % 4)
        return base64.urlsafe_b64decode(value + padding)
    except Exception as error:
        raise AuthTokenError("malformed bearer token") from error


def _json_object(segment: str) -> dict[str, Any]:
    try:
        value = json.loads(_decode_segment(segment))
    except (UnicodeDecodeError, json.JSONDecodeError) as error:
        raise AuthTokenError("malformed bearer token") from error
    if not isinstance(value, dict):
        raise AuthTokenError("malformed bearer token")
    return value


def _numeric_date(claims: dict[str, Any], name: str) -> float:
    value = claims.get(name)
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        raise AuthTokenError(f"missing or invalid {name} claim")
    numeric = float(value)
    if not math.isfinite(numeric):
        raise AuthTokenError(f"invalid {name} claim")
    return numeric


def decode_tutor_access_token(
    token: str,
    settings: Settings,
    *,
    now: datetime | None = None,
) -> AuthenticatedPrincipal:
    if settings.tutor_api_mode != "production":
        raise AuthConfigurationError("production Tutor API is disabled")
    return decode_access_token(token, settings, now=now)


def signing_config(settings: Settings) -> tuple[bytes, str, str]:
    """The secret, issuer and audience every MindBridge access token uses."""
    secret = settings.tutor_auth_jwt_secret.get_secret_value().encode()
    issuer = settings.tutor_auth_jwt_issuer.strip()
    audience = settings.tutor_auth_jwt_audience.strip()
    if len(secret) < 32 or not issuer or not audience:
        raise AuthConfigurationError("authentication is not configured")
    return secret, issuer, audience


def decode_access_token(
    token: str,
    settings: Settings,
    *,
    now: datetime | None = None,
) -> AuthenticatedPrincipal:
    """Verify a bearer access token for any module (the Tutor adds its own mode check)."""
    secret = settings.tutor_auth_jwt_secret.get_secret_value().encode()
    issuer = settings.tutor_auth_jwt_issuer.strip()
    audience = settings.tutor_auth_jwt_audience.strip()
    if len(secret) < 32 or not issuer or not audience:
        raise AuthConfigurationError("production Tutor authentication is not configured")
    if settings.tutor_auth_clock_skew_seconds < 0:
        raise AuthConfigurationError("authentication clock skew must not be negative")
    if not token or len(token) > 8192:
        raise AuthTokenError("malformed bearer token")

    parts = token.split(".")
    if len(parts) != 3 or any(not part for part in parts):
        raise AuthTokenError("malformed bearer token")
    header = _json_object(parts[0])
    claims = _json_object(parts[1])
    if header.get("alg") != "HS256" or header.get("typ", "JWT") != "JWT":
        raise AuthTokenError("unsupported bearer token")
    signed = f"{parts[0]}.{parts[1]}".encode()
    expected = hmac.new(secret, signed, hashlib.sha256).digest()
    supplied = _decode_segment(parts[2])
    if not hmac.compare_digest(expected, supplied):
        raise AuthTokenError("invalid bearer token signature")

    current = (now or datetime.now(UTC)).timestamp()
    leeway = settings.tutor_auth_clock_skew_seconds
    expires_at = _numeric_date(claims, "exp")
    issued_at = _numeric_date(claims, "iat")
    not_before = claims.get("nbf", issued_at)
    if (
        isinstance(not_before, bool)
        or not isinstance(not_before, (int, float))
        or not math.isfinite(float(not_before))
    ):
        raise AuthTokenError("invalid nbf claim")
    if (
        expires_at <= current - leeway
        or issued_at > current + leeway
        or not_before > current + leeway
    ):
        raise AuthTokenError("expired or not-yet-valid bearer token")
    if expires_at <= issued_at:
        raise AuthTokenError("invalid bearer token lifetime")
    if claims.get("iss") != issuer:
        raise AuthTokenError("invalid bearer token issuer")
    token_audience = claims.get("aud")
    audiences = token_audience if isinstance(token_audience, list) else [token_audience]
    if audience not in audiences:
        raise AuthTokenError("invalid bearer token audience")

    try:
        principal_id = UUID(str(claims["sub"]))
        role = PrincipalRole(str(claims["role"]))
    except (KeyError, TypeError, ValueError) as error:
        raise AuthTokenError("invalid principal claims") from error

    learner_id: UUID | None = None
    learner_claim = claims.get("learner_id")
    if role is PrincipalRole.LEARNER:
        if learner_claim is None:
            raise AuthTokenError("learner token requires learner_id")
        try:
            learner_id = UUID(str(learner_claim))
        except ValueError as error:
            raise AuthTokenError("invalid learner_id claim") from error
    elif learner_claim is not None:
        raise AuthTokenError("non-learner token must not carry learner_id")

    return AuthenticatedPrincipal(
        principal_id=principal_id,
        role=role,
        learner_id=learner_id,
    )


def require_tutor_principal(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> AuthenticatedPrincipal:
    if settings.tutor_api_mode != "production":
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={"code": "TUTOR_PRODUCTION_DISABLED"},
        )
    if credentials is None or credentials.scheme.casefold() != "bearer":
        raise HTTPException(
            status.HTTP_401_UNAUTHORIZED,
            detail={"code": "AUTHENTICATION_REQUIRED"},
            headers={"WWW-Authenticate": "Bearer"},
        )
    try:
        return decode_tutor_access_token(credentials.credentials, settings)
    except AuthConfigurationError as error:
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={"code": "TUTOR_AUTH_NOT_CONFIGURED"},
        ) from error
    except AuthTokenError as error:
        raise HTTPException(
            status.HTTP_401_UNAUTHORIZED,
            detail={"code": "INVALID_ACCESS_TOKEN"},
            headers={"WWW-Authenticate": "Bearer"},
        ) from error


def _encode_segment(value: bytes) -> str:
    return base64.urlsafe_b64encode(value).rstrip(b"=").decode()


def issue_access_token(
    principal: AuthenticatedPrincipal,
    settings: Settings,
    *,
    minutes: int,
    now: datetime | None = None,
) -> str:
    """Sign a short-lived HS256 access token that `decode_access_token` accepts."""
    secret, issuer, audience = signing_config(settings)
    issued = int((now or datetime.now(UTC)).timestamp())
    claims: dict[str, Any] = {
        "sub": str(principal.principal_id),
        "role": principal.role.value,
        "iss": issuer,
        "aud": audience,
        "iat": issued,
        "exp": issued + minutes * 60,
    }
    if principal.learner_id is not None:
        claims["learner_id"] = str(principal.learner_id)
    header = _encode_segment(json.dumps({"alg": "HS256", "typ": "JWT"}).encode())
    body = _encode_segment(json.dumps(claims, separators=(",", ":")).encode())
    signature = hmac.new(secret, f"{header}.{body}".encode(), hashlib.sha256).digest()
    return f"{header}.{body}.{_encode_segment(signature)}"


def require_principal(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> AuthenticatedPrincipal:
    """The signed-in account or child of this request, for any module."""
    if credentials is None or credentials.scheme.casefold() != "bearer":
        raise HTTPException(
            status.HTTP_401_UNAUTHORIZED,
            detail={"code": "AUTHENTICATION_REQUIRED"},
            headers={"WWW-Authenticate": "Bearer"},
        )
    try:
        return decode_access_token(credentials.credentials, settings)
    except AuthConfigurationError as error:
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE, detail={"code": "AUTH_NOT_CONFIGURED"}
        ) from error
    except AuthTokenError as error:
        raise HTTPException(
            status.HTTP_401_UNAUTHORIZED,
            detail={"code": "INVALID_ACCESS_TOKEN"},
            headers={"WWW-Authenticate": "Bearer"},
        ) from error
