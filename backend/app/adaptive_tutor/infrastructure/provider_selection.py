"""Explicit provider selection and provider-family authorization helpers."""

from typing import Any

from app.adaptive_tutor.application.generation import DeterministicFakeLlmProvider, LlmProvider
from app.adaptive_tutor.infrastructure.gemini import GeminiGenerationConfig, GeminiLlmProvider
from app.adaptive_tutor.infrastructure.openai_provider import (
    OpenAIGenerationConfig,
    OpenAIResponsesLlmProvider,
)
from app.config import Settings


class TutorProviderConfigurationError(ValueError):
    """Tutor generation provider selection is missing or unsupported."""


def select_tutor_llm_provider(
    settings: Settings,
    *,
    openai_client: Any | None = None,
    gemini_client: Any | None = None,
) -> LlmProvider:
    """Select exactly one configured provider; never fall back implicitly."""

    selection = settings.tutor_llm_provider.strip().casefold()
    if selection == "fake":
        return DeterministicFakeLlmProvider()
    if selection == "openai":
        return OpenAIResponsesLlmProvider(
            OpenAIGenerationConfig.from_settings(settings),
            client=openai_client,
        )
    if selection == "gemini":
        return GeminiLlmProvider(
            GeminiGenerationConfig.from_settings(settings),
            client=gemini_client,
        )
    if not selection:
        raise TutorProviderConfigurationError("TUTOR_LLM_PROVIDER must be explicitly configured")
    raise TutorProviderConfigurationError(
        "TUTOR_LLM_PROVIDER must be 'fake', 'openai' or 'gemini'"
    )


def configured_authorized_provider_names(settings: Settings) -> frozenset[str]:
    return frozenset(
        value.strip()
        for value in settings.tutor_research_authorized_generation_providers.split(",")
        if value.strip()
    )


def provider_family(provider_name: str) -> str:
    """Return a conservative provider family for independence checks."""

    normalized = provider_name.strip().casefold().replace("_", "-")
    if "openai" in normalized:
        return "openai"
    if "gemini" in normalized or "google" in normalized:
        return "google"
    if "anthropic" in normalized or "claude" in normalized:
        return "anthropic"
    return normalized


def providers_are_independent(generator_name: str, verifier_name: str) -> bool:
    generator_family = provider_family(generator_name)
    verifier_family = provider_family(verifier_name)
    return bool(generator_family and verifier_family and generator_family != verifier_family)
