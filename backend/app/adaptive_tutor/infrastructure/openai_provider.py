"""OpenAI Responses API adapter for provider-neutral Tutor generation."""

import json
from collections.abc import Callable
from dataclasses import dataclass, field
from math import isfinite
from typing import Any, Protocol

import httpx

from app.adaptive_tutor.application.generation import (
    GenerationPrompt,
    LlmProviderError,
    LlmProviderUnavailableError,
    ProviderFailureReason,
)
from app.config import Settings

OPENAI_PROVIDER_NAME = "openai-responses"
_REASONING_EFFORTS = frozenset({"minimal", "low", "medium", "high", "xhigh", "max"})
_TIMEOUT_STATUS_CODES = frozenset({408, 504})
_RATE_LIMIT_STATUS_CODES = frozenset({429})
_UNAVAILABLE_STATUS_CODES = frozenset({500, 502, 503, 529})
_AUTH_STATUS_CODES = frozenset({401, 403})
_NOT_FOUND_STATUS_CODES = frozenset({404})
_INVALID_REQUEST_STATUS_CODES = frozenset({400, 409, 422})

_TUTOR_RESPONSE_SCHEMA = {
    "type": "object",
    "properties": {
        "response_text": {
            "type": "string",
            "description": "The proposed learner-facing tutor response only.",
        }
    },
    "required": ["response_text"],
    "additionalProperties": False,
}


class OpenAIConfigurationError(ValueError):
    """OpenAI generation configuration is invalid."""


class OpenAIClientConfig(Protocol):
    api_key: str
    timeout_seconds: float


@dataclass(frozen=True, slots=True)
class OpenAIGenerationConfig:
    """Non-secret Responses API controls plus an API key excluded from representations."""

    api_key: str = field(repr=False)
    model: str
    timeout_seconds: float = 30.0
    max_output_tokens: int = 512
    reasoning_effort: str = "medium"

    @classmethod
    def from_settings(cls, settings: Settings) -> "OpenAIGenerationConfig":
        config = cls(
            api_key=settings.tutor_openai_api_key.strip(),
            model=settings.tutor_openai_model.strip(),
            timeout_seconds=settings.tutor_openai_timeout_seconds,
            max_output_tokens=settings.tutor_openai_max_output_tokens,
            reasoning_effort=settings.tutor_openai_reasoning_effort.strip().casefold(),
        )
        config.validate_controls()
        return config

    def validate_controls(self) -> None:
        if not isfinite(self.timeout_seconds) or self.timeout_seconds <= 0:
            raise OpenAIConfigurationError("OpenAI timeout must be greater than zero")
        if self.max_output_tokens < 1:
            raise OpenAIConfigurationError("OpenAI max output tokens must be positive")
        if self.reasoning_effort and self.reasoning_effort not in _REASONING_EFFORTS:
            raise OpenAIConfigurationError(
                "OpenAI reasoning effort must be blank, minimal, low, medium, high, xhigh or max"
            )


class OpenAIResponsesLlmProvider:
    """Synchronous OpenAI Responses adapter with strict structured output and no storage."""

    name = OPENAI_PROVIDER_NAME

    def __init__(
        self,
        config: OpenAIGenerationConfig,
        *,
        client: Any | None = None,
        client_factory: Callable[[OpenAIGenerationConfig], Any] | None = None,
    ) -> None:
        config.validate_controls()
        self.config = config
        self._client = client
        self._client_factory = client_factory or create_openai_client

    def generate(self, prompt: GenerationPrompt) -> str:
        if not self.config.api_key:
            raise LlmProviderUnavailableError(
                "OpenAI API key is not configured",
                reason=ProviderFailureReason.PROVIDER_NOT_CONFIGURED,
            )
        if not self.config.model:
            raise LlmProviderUnavailableError(
                "OpenAI model is not configured",
                reason=ProviderFailureReason.PROVIDER_NOT_CONFIGURED,
            )

        request: dict[str, object] = {
            "model": self.config.model,
            "instructions": prompt.system_instruction,
            "input": prompt.user_content,
            "max_output_tokens": self.config.max_output_tokens,
            # Tutor conversation state is owned by MindBridge. Provider-side retention is disabled.
            "store": False,
            "text": {
                "format": {
                    "type": "json_schema",
                    "name": "mindbridge_tutor_response",
                    "strict": True,
                    "schema": _TUTOR_RESPONSE_SCHEMA,
                }
            },
        }
        if self.config.reasoning_effort:
            request["reasoning"] = {"effort": self.config.reasoning_effort}

        try:
            client = self._client or self._client_factory(self.config)
            response = client.responses.create(**request)
            return _structured_response_text(response)
        except Exception as error:  # noqa: BLE001 - normalize third-party SDK failures
            _raise_provider_error(error)


def create_openai_client(config: OpenAIClientConfig) -> Any:
    try:
        from openai import OpenAI
    except ImportError as error:
        raise LlmProviderUnavailableError(
            "Install the backend 'openai' extra to use OpenAI generation",
            reason=ProviderFailureReason.PROVIDER_SDK_NOT_INSTALLED,
        ) from error

    return OpenAI(
        api_key=config.api_key,
        timeout=config.timeout_seconds,
        max_retries=0,
    )


def _structured_response_text(response: object) -> str:
    if getattr(response, "status", None) == "incomplete":
        raise LlmProviderError(
            "OpenAI returned an incomplete response",
            reason=ProviderFailureReason.EMPTY_OR_MALFORMED_RESPONSE,
        )
    if _contains_refusal(response):
        raise LlmProviderError(
            "OpenAI refused the response",
            reason=ProviderFailureReason.RESPONSE_BLOCKED,
        )

    raw = getattr(response, "output_text", "")
    if not isinstance(raw, str) or not raw.strip():
        raise LlmProviderError(
            "OpenAI returned no structured output",
            reason=ProviderFailureReason.EMPTY_OR_MALFORMED_RESPONSE,
        )
    try:
        parsed = json.loads(raw)
    except json.JSONDecodeError as error:
        raise LlmProviderError(
            "OpenAI returned malformed structured output",
            reason=ProviderFailureReason.EMPTY_OR_MALFORMED_RESPONSE,
        ) from error
    if not isinstance(parsed, dict) or set(parsed) != {"response_text"}:
        raise LlmProviderError(
            "OpenAI returned an unexpected structured output shape",
            reason=ProviderFailureReason.EMPTY_OR_MALFORMED_RESPONSE,
        )
    text = parsed["response_text"]
    if not isinstance(text, str) or not text.strip():
        raise LlmProviderError(
            "OpenAI returned an empty tutor response",
            reason=ProviderFailureReason.EMPTY_OR_MALFORMED_RESPONSE,
        )
    return text.strip()


def _contains_refusal(response: object) -> bool:
    for item in getattr(response, "output", ()) or ():
        for content in getattr(item, "content", ()) or ():
            if getattr(content, "type", None) == "refusal":
                return True
            refusal = getattr(content, "refusal", None)
            if isinstance(refusal, str) and refusal.strip():
                return True
    return False


def _raise_provider_error(error: Exception) -> None:
    if isinstance(error, LlmProviderError):
        raise error
    if isinstance(error, (TimeoutError, httpx.TimeoutException)) or _is_openai_sdk_error(
        error, "APITimeoutError"
    ):
        raise LlmProviderUnavailableError(
            "OpenAI request timed out", reason=ProviderFailureReason.NETWORK_OR_TIMEOUT
        ) from None
    if isinstance(error, (ConnectionError, httpx.TransportError)) or _is_openai_sdk_error(
        error, "APIConnectionError"
    ):
        raise LlmProviderUnavailableError(
            "OpenAI network request failed", reason=ProviderFailureReason.NETWORK_OR_TIMEOUT
        ) from None

    status_code = _status_code(error)
    if status_code in _TIMEOUT_STATUS_CODES:
        raise LlmProviderUnavailableError(
            "OpenAI request timed out", reason=ProviderFailureReason.NETWORK_OR_TIMEOUT
        ) from None
    if status_code in _RATE_LIMIT_STATUS_CODES:
        raise LlmProviderUnavailableError(
            "OpenAI rate limit reached", reason=ProviderFailureReason.RATE_LIMITED
        ) from None
    if status_code in _UNAVAILABLE_STATUS_CODES:
        raise LlmProviderUnavailableError(
            "OpenAI is temporarily unavailable",
            reason=ProviderFailureReason.PROVIDER_TEMPORARILY_UNAVAILABLE,
        ) from None
    if status_code in _AUTH_STATUS_CODES:
        raise LlmProviderError(
            "OpenAI authentication failed", reason=ProviderFailureReason.AUTHENTICATION_FAILED
        ) from None
    if status_code in _NOT_FOUND_STATUS_CODES:
        raise LlmProviderError(
            "OpenAI model was not found", reason=ProviderFailureReason.MODEL_NOT_FOUND
        ) from None
    if status_code in _INVALID_REQUEST_STATUS_CODES:
        raise LlmProviderError(
            "OpenAI rejected the request", reason=ProviderFailureReason.INVALID_REQUEST
        ) from None
    raise LlmProviderError("OpenAI provider request failed") from None


def _is_openai_sdk_error(error: Exception, class_name: str) -> bool:
    """Recognize optional-SDK errors without importing OpenAI on fake/offline paths."""

    return any(
        base.__name__ == class_name and base.__module__.split(".", maxsplit=1)[0] == "openai"
        for base in type(error).__mro__
    )


def _status_code(error: Exception) -> int | None:
    value = getattr(error, "status_code", None)
    if isinstance(value, int):
        return value
    response = getattr(error, "response", None)
    value = getattr(response, "status_code", None)
    return value if isinstance(value, int) else None
