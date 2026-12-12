"""The loaded knowledge model: history in, mastery per skill out. CPU only."""

import hashlib
from collections.abc import Sequence
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path

import numpy as np
import torch

from app.knowledge_tracing.domain.attempt import HistoryItem
from app.knowledge_tracing.domain.feature_spec import (
    FeatureSpec,
    get_feature_spec,
    resolve_path,
)
from app.knowledge_tracing.infrastructure.ml.features import build_arrays
from app.knowledge_tracing.infrastructure.ml.inference import (
    item_probabilities,
    skill_probabilities,
)
from app.knowledge_tracing.infrastructure.ml.model import MindBridgeDKT, MindBridgeDKTV2

MODEL_FAMILY = "dkt-v3.0"  # MindBridgeDKT: head also sees in-skill count and correct rate
MODEL_FAMILY_V2 = "dkt-v2.1"  # MindBridgeDKTV2: earlier weights, kept for rollback

# The checkpoint says which class it belongs to: head.0.weight is [64, head input width].
# With the default sizes (hidden 96, skill embedding 32) the head input is 96 + 32 + 4 for v3
# and 96 + 32 + 2 for v2.
HEAD_WEIGHT_KEY = "head.0.weight"
ARCHITECTURES: dict[int, tuple[type[MindBridgeDKT] | type[MindBridgeDKTV2], str]] = {
    132: (MindBridgeDKT, MODEL_FAMILY),
    130: (MindBridgeDKTV2, MODEL_FAMILY_V2),
}
DIFFICULTY_ORDER = ("easy", "medium", "hard")
MASTERY_DECIMALS = 3  # the same rounding as the training script


@dataclass(frozen=True, slots=True)
class SkillMastery:
    """Chance of answering a MEDIUM-difficulty PAPER question of this skill correctly.

    `mastery` is None when the history holds fewer than the minimum attempts for the skill.
    `attempts` counts the answers inside the history window given to the model.
    """

    code: str
    index: int
    mastery: float | None
    attempts: int


class KnowledgeModel:
    def __init__(
        self, model: MindBridgeDKT | MindBridgeDKTV2, spec: FeatureSpec, version: str
    ) -> None:
        self.model = model.eval()
        self.spec = spec
        self.version = version

    @classmethod
    def load(cls, weights_path: str | Path, spec: FeatureSpec) -> "KnowledgeModel":
        """Load a checkpoint into the class it was trained with, chosen from its own shapes.

        Rolling back to the v2 weights is therefore only a MODEL_WEIGHTS_PATH change.
        """
        path = resolve_path(str(weights_path))
        torch.set_num_threads(1)  # avoid thread fights with the web server
        state = torch.load(path, map_location="cpu", weights_only=True)
        head = state.get(HEAD_WEIGHT_KEY) if isinstance(state, dict) else None
        if not isinstance(head, torch.Tensor) or head.dim() != 2:
            raise RuntimeError(f"{path.name}: not a MindBridgeDKT checkpoint (no {HEAD_WEIGHT_KEY})")
        width = int(head.shape[1])
        if width not in ARCHITECTURES:
            known = ", ".join(f"{w} ({family})" for w, (_, family) in ARCHITECTURES.items())
            raise RuntimeError(
                f"{path.name}: {HEAD_WEIGHT_KEY} has input width {width}; "
                f"expected one of {known}"
            )
        model_class, family = ARCHITECTURES[width]
        model = model_class(num_skills=len(spec.skills), use_source=True)
        model.load_state_dict(state)  # strict: any other mismatch still fails loudly
        digest = hashlib.sha256(path.read_bytes()).hexdigest()[:8]
        return cls(model, spec, f"{family}-{digest}")

    def mastery(self, history: Sequence[HistoryItem]) -> list[SkillMastery]:
        """One entry per skill in spec order. An empty history gives all-unknown."""
        arrays = build_arrays(history, self.spec.history_cap)
        if len(arrays) == 0:
            return [SkillMastery(code, i, None, 0) for i, code in enumerate(self.spec.skills)]
        probabilities, counts = skill_probabilities(
            self.model,
            arrays.skills,
            arrays.corrects,
            arrays.sources,
            arrays.penalties,
            num_skills=len(self.spec.skills),
            difficulty=self.spec.difficulty_values["medium"],
        )
        minimum = self.spec.min_attempts_for_known_skill
        return [
            SkillMastery(
                code=code,
                index=index,
                mastery=(
                    round(float(probabilities[index]), MASTERY_DECIMALS)
                    if counts[index] >= minimum
                    else None
                ),
                attempts=int(counts[index]),
            )
            for index, code in enumerate(self.spec.skills)
        ]

    def item_probabilities(self, history: Sequence[HistoryItem]) -> np.ndarray | None:
        """P(correct) on a paper question per (skill, easy/medium/hard); shape (30, 3).

        None for a brand-new learner: the paper generator then uses diagnostic mode.
        Computed for unknown skills too; the generator decides how to treat those.
        """
        arrays = build_arrays(history, self.spec.history_cap)
        if len(arrays) == 0:
            return None
        return item_probabilities(
            self.model,
            arrays.skills,
            arrays.corrects,
            arrays.sources,
            arrays.penalties,
            num_skills=len(self.spec.skills),
            difficulties=[self.spec.difficulty_values[name] for name in DIFFICULTY_ORDER],
        )


@lru_cache
def get_knowledge_model() -> KnowledgeModel:
    from app.config import get_settings

    return KnowledgeModel.load(get_settings().model_weights_path, get_feature_spec())
