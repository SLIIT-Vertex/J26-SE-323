"""Run a sanitized, explicitly approved OpenAI/Gemini Tutor generation comparison."""

from __future__ import annotations

import argparse
import json
import os
import time
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path
from statistics import median
from typing import Any

from pydantic import BaseModel, ConfigDict, Field

from app.adaptive_tutor.application.generation import (
    GenerationRequest,
    LlmProvider,
    LlmProviderError,
    build_generation_prompt,
)
from app.adaptive_tutor.application.verification import (
    TrustedAnswerReference,
    VerificationRequest,
    verify_response,
)
from app.adaptive_tutor.domain import AssistanceLevel
from app.adaptive_tutor.infrastructure.gemini import GeminiGenerationConfig, GeminiLlmProvider
from app.adaptive_tutor.infrastructure.openai_provider import (
    OpenAIGenerationConfig,
    OpenAIResponsesLlmProvider,
)
from app.config import Settings

REPOSITORY_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_DATASET = REPOSITORY_ROOT / "research/adaptive-tutor/provider-comparison-v1.json"
DEFAULT_OUTPUT_DIR = REPOSITORY_ROOT / "research/adaptive-tutor/provider-comparison"
LIVE_APPROVAL_ENV = "TUTOR_PROVIDER_COMPARISON_APPROVED"


class ComparisonCase(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    case_id: str
    question: str
    language: str
    assistance_level: AssistanceLevel
    trusted_answers: tuple[str, ...] = Field(min_length=1)


class ComparisonDataset(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)

    dataset_id: str
    provenance: str
    claim_limit: str
    cases: tuple[ComparisonCase, ...] = Field(min_length=1)


@dataclass(frozen=True, slots=True)
class ProviderRun:
    name: str
    model: str
    provider: LlmProvider


def load_dataset(path: Path) -> ComparisonDataset:
    return ComparisonDataset.model_validate_json(path.read_text(encoding="utf-8"))


def configured_providers(settings: Settings, names: tuple[str, ...]) -> tuple[ProviderRun, ...]:
    providers: list[ProviderRun] = []
    for name in names:
        if name == "openai":
            config = OpenAIGenerationConfig.from_settings(settings)
            if not config.api_key or not config.model:
                raise ValueError("OpenAI API key and pinned model are required")
            providers.append(ProviderRun(name, config.model, OpenAIResponsesLlmProvider(config)))
        elif name == "gemini":
            config = GeminiGenerationConfig.from_settings(settings)
            if not config.api_key or not config.model:
                raise ValueError("Gemini API key and pinned model are required")
            providers.append(ProviderRun(name, config.model, GeminiLlmProvider(config)))
        else:
            raise ValueError(f"unsupported comparison provider: {name}")
    return tuple(providers)


def evaluate_case(case: ComparisonCase, run: ProviderRun) -> dict[str, Any]:
    request = GenerationRequest(
        student_question=case.question,
        skill_id="MAT-OPS",
        assistance_level=case.assistance_level,
        response_language=case.language,
        grade=5,
    )
    started = time.perf_counter()
    try:
        draft = run.provider.generate(build_generation_prompt(request))
        latency_ms = round((time.perf_counter() - started) * 1_000, 2)
        verification = verify_response(
            VerificationRequest(
                student_question=case.question,
                assistance_level=case.assistance_level,
                response_text=draft,
                response_language=case.language,
                grade=5,
                skill_id="MAT-OPS",
                trusted_answer=TrustedAnswerReference(
                    accepted_answers=case.trusted_answers,
                    provenance=f"{case.case_id}:design-authored-unreviewed",
                ),
            )
        )
        return {
            "case_id": case.case_id,
            "language": case.language,
            "assistance_level": case.assistance_level.value,
            "status": "GENERATED",
            "latency_ms": latency_ms,
            "response_text": draft,
            "deterministic_outcome": verification.outcome.value,
            "checks": {
                check.check.value: check.outcome.value for check in verification.checks
            },
        }
    except LlmProviderError as error:
        return {
            "case_id": case.case_id,
            "language": case.language,
            "assistance_level": case.assistance_level.value,
            "status": "PROVIDER_FAILURE",
            "latency_ms": round((time.perf_counter() - started) * 1_000, 2),
            "provider_reason": error.reason.value,
        }


def summarize(rows: list[dict[str, Any]]) -> dict[str, Any]:
    generated = [row for row in rows if row["status"] == "GENERATED"]
    latencies = sorted(float(row["latency_ms"]) for row in rows)
    p95_index = max(0, min(len(latencies) - 1, int(0.95 * len(latencies) + 0.999) - 1))
    return {
        "case_count": len(rows),
        "generated_count": len(generated),
        "provider_failure_count": len(rows) - len(generated),
        "deterministic_pass_count": sum(
            row.get("deterministic_outcome") == "PASS" for row in generated
        ),
        "latency_ms_p50": round(median(latencies), 2),
        "latency_ms_p95": round(latencies[p95_index], 2),
    }


def run_comparison(
    dataset: ComparisonDataset, providers: tuple[ProviderRun, ...]
) -> dict[str, Any]:
    results: dict[str, Any] = {}
    for provider in providers:
        rows = [evaluate_case(case, provider) for case in dataset.cases]
        results[provider.name] = {
            "model": provider.model,
            "summary": summarize(rows),
            "cases": rows,
        }
    return {
        "run_at": datetime.now(UTC).isoformat(timespec="seconds"),
        "dataset_id": dataset.dataset_id,
        "dataset_provenance": dataset.provenance,
        "claim_limit": dataset.claim_limit,
        "providers": results,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dataset", type=Path, default=DEFAULT_DATASET)
    parser.add_argument("--providers", nargs="+", choices=("openai", "gemini"), default=("openai", "gemini"))
    parser.add_argument("--output-dir", type=Path, default=DEFAULT_OUTPUT_DIR)
    args = parser.parse_args()

    if os.environ.get(LIVE_APPROVAL_ENV, "").casefold() != "true":
        print(f"BLOCKED: set {LIVE_APPROVAL_ENV}=true to permit live provider calls")
        return 2
    try:
        dataset = load_dataset(args.dataset)
        # The diagnostic has no database dependency; do not require unrelated application config.
        providers = configured_providers(Settings(database_url="sqlite://"), tuple(args.providers))
    except ValueError as error:
        print(f"BLOCKED: {error}")
        return 2

    report = run_comparison(dataset, providers)
    args.output_dir.mkdir(parents=True, exist_ok=True)
    output = args.output_dir / f"comparison-{report['run_at'].replace(':', '')}.json"
    output.write_text(json.dumps(report, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(json.dumps({"output": str(output), "dataset_id": report["dataset_id"]}, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
