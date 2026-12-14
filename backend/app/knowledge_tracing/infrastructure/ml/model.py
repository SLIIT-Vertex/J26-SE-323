"""The knowledge tracing network. Must stay identical to the training code
(research/knowledge-tracing/model_v3.py), or the saved weights will not fit.

`MindBridgeDKT` is the v3 architecture (weights mindbridge_dkt_mixed_v3.pt). `MindBridgeDKTV2` is
the earlier architecture, kept for rollback (weights mindbridge_dkt_v2_best.pt and
mindbridge_dkt_mixed_v2.pt). The two weight formats do not load into each other's class.
"""

import torch
import torch.nn.functional as F
from torch import nn


class MindBridgeDKT(nn.Module):
    """v3: GRU over the answer history, then a head that sees the NEXT question's skill, source
    and difficulty, plus how often this learner has met that skill before and their correct rate
    in it. Both extras are computed here from the same input arrays, so callers are unchanged.
    `use_source=False` hides the source from the model (training ablation)."""

    def __init__(
        self, num_skills: int = 30, use_source: bool = True, emb: int = 32, hidden: int = 96
    ) -> None:
        super().__init__()
        self.use_source = use_source
        self.num_skills = num_skills
        self.skill_emb = nn.Embedding(num_skills, emb)
        self.gru = nn.GRU(emb + 3, hidden, num_layers=2, batch_first=True, dropout=0.3)
        # hidden + emb + 4: source, difficulty, in-skill count, in-skill rate
        self.head = nn.Sequential(
            nn.Linear(hidden + emb + 4, 64), nn.ReLU(), nn.Dropout(0.2), nn.Linear(64, 1)
        )

    def forward(
        self,
        skills: torch.Tensor,
        corrects: torch.Tensor,
        sources: torch.Tensor,
        penalties: torch.Tensor,
        diffs: torch.Tensor,
    ) -> torch.Tensor:
        src = sources if self.use_source else torch.zeros_like(sources)
        e = self.skill_emb(skills)
        h, _ = self.gru(torch.cat([e, corrects[..., None], src[..., None], penalties[..., None]], -1))

        # Per-skill history summary for the queried skill at each step.
        # cnt[b, t, s] = how many times skill s appears in history[0..t]
        oh = F.one_hot(skills[:, :-1], self.num_skills).float()
        cnt = oh.cumsum(1)
        cor = (oh * corrects[:, :-1, None]).cumsum(1)

        q = skills[:, 1:].unsqueeze(-1)
        n_k = cnt.gather(2, q).squeeze(-1)
        s_k = cor.gather(2, q).squeeze(-1)

        seen = (n_k > 0).float()
        rate = s_k / n_k.clamp(min=1)
        rate = rate * seen + 0.5 * (1 - seen)  # 0.5 when the skill is new
        n_norm = (n_k / 20.0).clamp(max=1.0)  # 20 attempts counts as "a lot"

        qv = torch.cat(
            [e[:, 1:], src[:, 1:, None], diffs[:, 1:, None], n_norm[..., None], rate[..., None]],
            -1,
        )
        return self.head(torch.cat([h[:, :-1], qv], -1)).squeeze(-1)  # logits for steps 1..T-1


class MindBridgeDKTV2(nn.Module):
    """v2 (kept for rollback): GRU over the answer history, then a head that sees the NEXT
    question's skill, source and difficulty. Training script:
    research/knowledge-tracing/mindbridge_dkt_v2.py, Cell 6."""

    def __init__(
        self, num_skills: int = 30, use_source: bool = True, emb: int = 32, hidden: int = 96
    ) -> None:
        super().__init__()
        self.use_source = use_source
        self.skill_emb = nn.Embedding(num_skills, emb)
        self.gru = nn.GRU(emb + 3, hidden, num_layers=2, batch_first=True, dropout=0.3)
        self.head = nn.Sequential(
            nn.Linear(hidden + emb + 2, 64), nn.ReLU(), nn.Dropout(0.2), nn.Linear(64, 1)
        )

    def forward(
        self,
        skills: torch.Tensor,
        corrects: torch.Tensor,
        sources: torch.Tensor,
        penalties: torch.Tensor,
        diffs: torch.Tensor,
    ) -> torch.Tensor:
        src = sources if self.use_source else torch.zeros_like(sources)
        e = self.skill_emb(skills)
        h, _ = self.gru(torch.cat([e, corrects[..., None], src[..., None], penalties[..., None]], -1))
        q = torch.cat([e[:, 1:], src[:, 1:, None], diffs[:, 1:, None]], -1)  # next question's info
        return self.head(torch.cat([h[:, :-1], q], -1)).squeeze(-1)  # logits for steps 1..T-1
