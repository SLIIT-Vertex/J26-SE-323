"""Opt-in, single-call OpenAI connectivity check with a fixed non-sensitive prompt."""

import json
import os

from app.adaptive_tutor.application import (
    GenerationPrompt,
    LlmProviderError,
    LlmProviderUnavailableError,
)
from app.adaptive_tutor.domain import AssistanceLevel
from app.adaptive_tutor.infrastructure import OpenAIResponsesLlmProvider, select_tutor_llm_provider
from app.config import get_settings

_PROMPT = GenerationPrompt(
    assistance_level=AssistanceLevel.INDEPENDENT_RETRY,
    system_instruction="This is a connectivity check. Reply with exactly one word.",
    user_content="Reply with the word: ready",
)


def main() -> int:
    if os.environ.get("OPENAI_CONNECTIVITY_CHECK_ENABLED", "").casefold() != "true":
        raise PermissionError(
            "set OPENAI_CONNECTIVITY_CHECK_ENABLED=true to permit one live OpenAI request"
        )
    provider = select_tutor_llm_provider(get_settings())
    if not isinstance(provider, OpenAIResponsesLlmProvider):
        raise TypeError("Set TUTOR_LLM_PROVIDER=openai for the connectivity check")

    observation: dict[str, object] = {"model": provider.config.model}
    try:
        text = provider.generate(_PROMPT)
    except LlmProviderUnavailableError as error:
        observation.update(outcome="PROVIDER_UNAVAILABLE", reason_code=error.reason.value)
    except LlmProviderError as error:
        observation.update(outcome="PROVIDER_ERROR", reason_code=error.reason.value)
    else:
        observation.update(outcome="GENERATED", reply=text.strip()[:80])

    print(json.dumps(observation, indent=2))
    return 0 if observation["outcome"] == "GENERATED" else 1


if __name__ == "__main__":
    raise SystemExit(main())
