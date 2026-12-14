import json
from pathlib import Path
from types import SimpleNamespace

import pytest

from app.adaptive_tutor.application.skill_mapper_contracts import (
    ConversationTurn,
    SkillMappingRequest,
)
from app.adaptive_tutor.domain import (
    ConversationRole,
    LearningIntent,
    SkillMappingReasonCode,
    SkillMappingStatus,
    SkillNode,
)
from app.adaptive_tutor.infrastructure.openai_skill_mapper import (
    OpenAISkillMapperConfig,
    OpenAISkillMapperConfigurationError,
    OpenAISkillMapperError,
    OpenAIStructuredSkillMapper,
    SharedSkillContext,
    load_shared_skill_context,
)
from app.adaptive_tutor.infrastructure.skill_taxonomy import XlsxSkillTaxonomyCatalog

REPOSITORY_ROOT = Path(__file__).resolve().parents[3]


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


def nodes() -> tuple[SkillNode, ...]:
    return (
        SkillNode("MAT", "MAT-FRC", "Fractions", "භාග", "Fractions and decimals."),
        SkillNode("MAT", "MAT-OPS", "Operations", "ගණිත කර්ම", "Four operations."),
        SkillNode("MAT", "MAT-TIM", "Time", "කාලය", "Clocks and calendars."),
    )


def shared() -> SharedSkillContext:
    return SharedSkillContext(
        feature_skill_ids=("MAT-FRC", "MAT-OPS", "MAT-TIM"),
        sub_skill_aliases={"MAT-FRC": ("MAT-DEC",), "MAT-OPS": ("MAT-DIV",)},
        game_item_examples={"MAT-FRC": ("G5-MAT-FRC-HALF-WHOLE-01",)},
    )


def config(**overrides: object) -> OpenAISkillMapperConfig:
    values: dict[str, object] = {
        "api_key": "test-key",
        "model": "test-model",
        "timeout_seconds": 12.0,
        "max_output_tokens": 700,
        "reasoning_effort": "low",
    }
    values.update(overrides)
    return OpenAISkillMapperConfig(**values)  # type: ignore[arg-type]


def response(document: dict[str, object]) -> SimpleNamespace:
    return SimpleNamespace(
        status="completed",
        output=(),
        output_text=json.dumps(document, ensure_ascii=False),
    )


def matched_document() -> dict[str, object]:
    return {
        "status": "MATCHED",
        "intent": "EXPLANATION_REQUEST",
        "skill_id": "MAT-FRC",
        "confidence": 0.94,
        "candidate_skills": [],
        "clarification_needed": False,
        "clarification_question": None,
        "reason_codes": ["DIRECT_SKILL_EVIDENCE"],
    }


def test_openai_mapper_uses_master_taxonomy_strict_schema_and_untrusted_input() -> None:
    client = RecordingClient(response(matched_document()))
    mapper = OpenAIStructuredSkillMapper(nodes(), shared(), config(), client=client)
    request = SkillMappingRequest(
        learner_message="මේ fraction eka explain pannunga",
        conversation_context=(
            ConversationTurn(role=ConversationRole.LEARNER, message="We were dividing."),
        ),
        active_skill_id="MAT-OPS",
        preferred_language="si",
    )

    result = mapper.map(request)

    assert result.status is SkillMappingStatus.MATCHED
    assert result.intent is LearningIntent.EXPLANATION_REQUEST
    assert result.skill_id == "MAT-FRC"
    assert result.reason_codes == (SkillMappingReasonCode.DIRECT_SKILL_EVIDENCE,)
    call = client.responses.calls[0]
    assert call["model"] == "test-model"
    assert call["store"] is False
    assert call["reasoning"] == {"effort": "low"}
    assert "MAT-FRC" in call["instructions"]
    assert "MAT-DIV" in call["instructions"]
    assert "මේ fraction eka explain pannunga" not in call["instructions"]
    assert json.loads(call["input"])["learner_message"] == request.learner_message
    output_format = call["text"]["format"]  # type: ignore[index]
    assert output_format["type"] == "json_schema"
    assert output_format["strict"] is True
    assert output_format["schema"]["additionalProperties"] is False


def test_master_instruction_contains_every_excel_skill_and_shared_crosswalk() -> None:
    excel_nodes = XlsxSkillTaxonomyCatalog(REPOSITORY_ROOT / "docs/skill_nodes.xlsx").load()
    context = load_shared_skill_context(
        feature_spec_path=REPOSITORY_ROOT / "shared/feature_spec.json",
        game_skill_map_path=REPOSITORY_ROOT / "shared/game_skill_map.json",
        canonical_skill_ids=tuple(node.skill_id for node in excel_nodes),
    )
    mapper = OpenAIStructuredSkillMapper(
        excel_nodes,
        context,
        config(),
        client=RecordingClient(response(matched_document())),
    )

    assert len(excel_nodes) == 30
    assert all(node.skill_id in mapper.instructions for node in excel_nodes)
    assert "MAT-DIV" in mapper.instructions
    assert "G5-MAT-ADD-CONTEXT-01" in mapper.instructions


def test_shared_resources_must_match_the_excel_taxonomy(tmp_path: Path) -> None:
    feature = tmp_path / "feature.json"
    feature.write_text(json.dumps({"skills": ["MAT-FRC"]}), encoding="utf-8")
    game = tmp_path / "game.json"
    game.write_text(
        json.dumps({"sub_skills": {"MAT-DIV": "NOT-REAL"}, "item_skills": {}}),
        encoding="utf-8",
    )

    with pytest.raises(OpenAISkillMapperConfigurationError, match="targets unknown"):
        load_shared_skill_context(
            feature_spec_path=feature,
            game_skill_map_path=game,
            canonical_skill_ids=("MAT-FRC",),
        )


@pytest.mark.parametrize(
    "bad_response",
    [
        SimpleNamespace(status="incomplete", output=(), output_text=""),
        SimpleNamespace(status="completed", output=(), output_text="not-json"),
        response({**matched_document(), "skill_id": "NOT-REAL"}),
        SimpleNamespace(
            status="completed",
            output=(SimpleNamespace(content=(SimpleNamespace(type="refusal", refusal="No"),)),),
            output_text="",
        ),
    ],
)
def test_mapper_fails_closed_for_incomplete_malformed_unknown_or_refused_output(
    bad_response: object,
) -> None:
    mapper = OpenAIStructuredSkillMapper(
        nodes(), shared(), config(), client=RecordingClient(bad_response)
    )

    with pytest.raises(OpenAISkillMapperError):
        mapper.map(SkillMappingRequest(learner_message="Help with this."))


@pytest.mark.parametrize("missing", ("api_key", "model"))
def test_mapper_does_not_call_provider_without_api_configuration(missing: str) -> None:
    client = RecordingClient(response(matched_document()))
    mapper = OpenAIStructuredSkillMapper(
        nodes(), shared(), config(**{missing: ""}), client=client
    )

    with pytest.raises(OpenAISkillMapperError, match="not configured"):
        mapper.map(SkillMappingRequest(learner_message="Help with fractions."))

    assert not client.responses.calls


@pytest.mark.parametrize(
    "overrides",
    [
        {"timeout_seconds": 0},
        {"timeout_seconds": float("inf")},
        {"max_output_tokens": 0},
        {"reasoning_effort": "extreme"},
    ],
)
def test_invalid_mapper_controls_fail_explicitly(overrides: dict[str, object]) -> None:
    with pytest.raises(OpenAISkillMapperConfigurationError):
        OpenAIStructuredSkillMapper(nodes(), shared(), config(**overrides))


def test_mapper_api_key_is_not_exposed_in_configuration_repr() -> None:
    configured = config(api_key="must-not-appear")

    assert "must-not-appear" not in repr(configured)


def test_provider_errors_are_sanitized() -> None:
    client = RecordingClient(RuntimeError("secret provider request detail"))
    mapper = OpenAIStructuredSkillMapper(nodes(), shared(), config(), client=client)

    with pytest.raises(OpenAISkillMapperError) as caught:
        mapper.map(SkillMappingRequest(learner_message="Help with fractions."))

    assert "secret provider request detail" not in str(caught.value)
