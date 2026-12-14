from pathlib import Path

from app.adaptive_tutor.application.generation import GenerationPrompt
from app.adaptive_tutor.infrastructure.research_sessions import REHEARSAL_PROVIDER_NAME
from scripts.compare_tutor_providers import (
    ProviderRun,
    load_dataset,
    run_comparison,
)


class FixedProvider:
    name = REHEARSAL_PROVIDER_NAME

    def generate(self, prompt: GenerationPrompt) -> str:
        if prompt.assistance_level.value == "L0":
            return "Please try once more and share your thinking."
        return "Think about joining the two groups without stating the final total."


def test_frozen_provider_comparison_runs_offline_and_reports_denominators() -> None:
    dataset = load_dataset(
        Path(__file__).resolve().parents[3]
        / "research/adaptive-tutor/provider-comparison-v1.json"
    )

    report = run_comparison(
        dataset,
        (ProviderRun("offline-test", "fixed-v1", FixedProvider()),),
    )

    result = report["providers"]["offline-test"]
    assert report["dataset_provenance"] == "DESIGN_AUTHORED_UNREVIEWED"
    assert result["summary"]["case_count"] == 12
    assert result["summary"]["generated_count"] == 12
    assert result["summary"]["provider_failure_count"] == 0
    assert len(result["cases"]) == 12
