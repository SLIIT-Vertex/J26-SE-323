from types import SimpleNamespace

import pytest

from app.adaptive_tutor.application import (
    GenerationPrompt,
    GenerationRequest,
    GenerationStatus,
    LlmProviderError,
    LlmProviderUnavailableError,
    ProviderFailureReason,
    generate_tutor_draft,
)
from app.adaptive_tutor.domain import AssistanceLevel
from app.adaptive_tutor.infrastructure.openai_provider import (
    OPENAI_PROVIDER_NAME,
    OpenAIConfigurationError,
    OpenAIGenerationConfig,
    OpenAIResponsesLlmProvider,
)
from app.adaptive_tutor.infrastructure.provider_selection import select_tutor_llm_provider
from app.config import Settings


class RecordingResponses:
    def __init__(self, outcome: object) -> None:
        self.outcome = outcome
        self.calls: list[dict[str, object]] = []

    def create(self, **kwargs: object) -> object:
        self.calls.append(kwargs)
        if isinstance(self.outcome, Exception):
            raise self.outcome
        return self.outcome


class RecordingClient:
    def __init__(self, outcome: object) -> None:
        self.responses = RecordingResponses(outcome)


class SdkError(Exception):
    def __init__(self, status_code: int) -> None:
        super().__init__("provider detail must not escape")
        self.status_code = status_code


OpenAISdkTimeout = type("APITimeoutError", (Exception,), {"__module__": "openai"})
OpenAISdkConnection = type("APIConnectionError", (Exception,), {"__module__": "openai"})


def response(text: str = "Try thinking about equal parts.") -> SimpleNamespace:
    return SimpleNamespace(
        status="completed",
        output_text=f'{{"response_text": "{text}"}}',
        output=(),
    )


def config(**overrides: object) -> OpenAIGenerationConfig:
    values: dict[str, object] = {
        "api_key": "test-openai-key",
        "model": "test-openai-model",
        "timeout_seconds": 12.0,
        "max_output_tokens": 321,
        "reasoning_effort": "medium",
    }
    values.update(overrides)
    return OpenAIGenerationConfig(**values)  # type: ignore[arg-type]


def prompt() -> GenerationPrompt:
    return GenerationPrompt(
        assistance_level=AssistanceLevel.CONCEPTUAL_HINT,
        system_instruction="Trusted system instruction.",
        user_content='USER_DATA_JSON\n{"student_question":"Help with fractions"}',
    )


def request() -> GenerationRequest:
    return GenerationRequest(
        student_question="Help with fractions.",
        skill_id="MAT-FRC",
        assistance_level=AssistanceLevel.CONCEPTUAL_HINT,
        response_language="en",
        grade=5,
    )


def settings(**overrides: object) -> Settings:
    values: dict[str, object] = {
        "_env_file": None,
        "database_url": "sqlite://",
        "tutor_llm_provider": "openai",
        "tutor_openai_api_key": "test-openai-key",
        "tutor_openai_model": "test-openai-model",
        "tutor_openai_timeout_seconds": 12.0,
        "tutor_openai_max_output_tokens": 321,
        "tutor_openai_reasoning_effort": "medium",
    }
    values.update(overrides)
    return Settings(**values)


def test_openai_responses_adapter_uses_strict_schema_and_disables_storage() -> None:
    client = RecordingClient(response())
    provider = OpenAIResponsesLlmProvider(config(), client=client)

    result = generate_tutor_draft(request(), provider)

    assert result.status is GenerationStatus.DRAFT_GENERATED
    assert result.draft_text == "Try thinking about equal parts."
    assert result.provider_name == OPENAI_PROVIDER_NAME
    call = client.responses.calls[0]
    assert call["model"] == "test-openai-model"
    assert "Grade 4-5 tutor" in call["instructions"]
    assert call["input"].startswith("USER_DATA_JSON\n")
    assert call["store"] is False
    assert call["max_output_tokens"] == 321
    assert call["reasoning"] == {"effort": "medium"}
    output_format = call["text"]["format"]  # type: ignore[index]
    assert output_format["type"] == "json_schema"
    assert output_format["strict"] is True
    assert output_format["schema"]["additionalProperties"] is False


def test_provider_selection_builds_openai_adapter_with_injected_client() -> None:
    provider = select_tutor_llm_provider(settings(), openai_client=RecordingClient(response()))

    assert isinstance(provider, OpenAIResponsesLlmProvider)
    assert provider.generate(prompt()) == "Try thinking about equal parts."


@pytest.mark.parametrize("missing", ("api_key", "model"))
def test_missing_configuration_fails_without_calling_provider(missing: str) -> None:
    client = RecordingClient(response())
    provider = OpenAIResponsesLlmProvider(config(**{missing: ""}), client=client)

    with pytest.raises(LlmProviderUnavailableError) as caught:
        provider.generate(prompt())

    assert caught.value.reason is ProviderFailureReason.PROVIDER_NOT_CONFIGURED
    assert not client.responses.calls


@pytest.mark.parametrize(
    ("outcome", "reason"),
    [
        (TimeoutError(), ProviderFailureReason.NETWORK_OR_TIMEOUT),
        (OpenAISdkTimeout(), ProviderFailureReason.NETWORK_OR_TIMEOUT),
        (OpenAISdkConnection(), ProviderFailureReason.NETWORK_OR_TIMEOUT),
        (SdkError(401), ProviderFailureReason.AUTHENTICATION_FAILED),
        (SdkError(404), ProviderFailureReason.MODEL_NOT_FOUND),
        (SdkError(429), ProviderFailureReason.RATE_LIMITED),
        (SdkError(503), ProviderFailureReason.PROVIDER_TEMPORARILY_UNAVAILABLE),
        (SdkError(400), ProviderFailureReason.INVALID_REQUEST),
        (SdkError(418), ProviderFailureReason.UNEXPECTED_PROVIDER_FAILURE),
    ],
)
def test_provider_failures_are_sanitized(outcome: Exception, reason: ProviderFailureReason) -> None:
    provider = OpenAIResponsesLlmProvider(config(), client=RecordingClient(outcome))

    with pytest.raises(LlmProviderError) as caught:
        provider.generate(prompt())

    assert caught.value.reason is reason
    assert "provider detail" not in str(caught.value)


def test_refusal_is_a_blocked_response() -> None:
    refusal = SimpleNamespace(
        status="completed",
        output_text="",
        output=(SimpleNamespace(content=(SimpleNamespace(type="refusal", refusal="No"),)),),
    )
    provider = OpenAIResponsesLlmProvider(config(), client=RecordingClient(refusal))

    with pytest.raises(LlmProviderError) as caught:
        provider.generate(prompt())

    assert caught.value.reason is ProviderFailureReason.RESPONSE_BLOCKED


@pytest.mark.parametrize(
    "bad_response",
    [
        SimpleNamespace(status="incomplete", output_text="", output=()),
        SimpleNamespace(status="completed", output_text="not-json", output=()),
        SimpleNamespace(status="completed", output_text="{}", output=()),
        SimpleNamespace(
            status="completed",
            output_text='{"response_text":"ok","extra":true}',
            output=(),
        ),
        SimpleNamespace(status="completed", output_text='{"response_text":""}', output=()),
    ],
)
def test_incomplete_or_malformed_structured_output_is_rejected(bad_response: object) -> None:
    provider = OpenAIResponsesLlmProvider(config(), client=RecordingClient(bad_response))

    with pytest.raises(LlmProviderError) as caught:
        provider.generate(prompt())

    assert caught.value.reason is ProviderFailureReason.EMPTY_OR_MALFORMED_RESPONSE


@pytest.mark.parametrize(
    "overrides",
    [
        {"timeout_seconds": 0},
        {"timeout_seconds": float("inf")},
        {"max_output_tokens": 0},
        {"reasoning_effort": "extreme"},
    ],
)
def test_invalid_generation_controls_fail_explicitly(overrides: dict[str, object]) -> None:
    with pytest.raises(OpenAIConfigurationError):
        OpenAIResponsesLlmProvider(config(**overrides))


def test_api_key_is_excluded_from_configuration_representation() -> None:
    secret = "must-not-appear"
    configured = config(api_key=secret)

    assert secret not in repr(configured)
