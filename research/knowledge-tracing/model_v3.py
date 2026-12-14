"""MindBridge knowledge-tracing model, v3.

Change from v2: the head receives two extra inputs, computed inside forward()
from the arrays the model already gets — for the question being asked, how many
times this learner has met that skill before, and their correct rate in it.

Why: vanilla DKT keeps one GRU hidden state for all 30 skills and cannot retain
per-skill state across many concurrent skills. Measured on a probe where half
the skills were answered 4/4 and half 0/4, the v2 model separated them by 0.003
AUC-equivalent in predicted mastery; v3 separates them by 0.171.

The model's INPUTS ARE UNCHANGED: the same skills / corrects / sources /
penalties / diffs tensors that features.py already builds, the same 140-step
history cap, the same difficulty encoding (0.0 easy, 0.5 medium, 1.0 hard) and
the same source encoding (1 digital, 0 paper). Only this class and the weights
file change.

Weights: mindbridge_dkt_mixed_v3.pt (head.0.weight is [64, 132]).
The v2 weights file is NOT loadable by this class, and vice versa.
"""
from __future__ import annotations

import torch
import torch.nn as nn
import torch.nn.functional as F

NUM_SKILLS = 30


class MindBridgeDKT(nn.Module):
    def __init__(self, num_skills: int = NUM_SKILLS, use_source: bool = True,
                 emb: int = 32, hidden: int = 96):
        super().__init__()
        self.use_source = use_source
        self.num_skills = num_skills
        self.skill_emb = nn.Embedding(num_skills, emb)
        self.gru = nn.GRU(emb + 3, hidden, num_layers=2,
                          batch_first=True, dropout=0.3)
        # hidden + emb + 4:  source, difficulty, in-skill count, in-skill rate
        self.head = nn.Sequential(
            nn.Linear(hidden + emb + 4, 64), nn.ReLU(),
            nn.Dropout(0.2), nn.Linear(64, 1),
        )

    def forward(self, skills, corrects, sources, penalties, diffs):
        src = sources if self.use_source else torch.zeros_like(sources)
        e = self.skill_emb(skills)

        h, _ = self.gru(torch.cat(
            [e, corrects[..., None], src[..., None], penalties[..., None]], -1))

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
        rate = rate * seen + 0.5 * (1 - seen)      # 0.5 when the skill is new
        n_norm = (n_k / 20.0).clamp(max=1.0)       # 20 attempts counts as "a lot"

        qv = torch.cat([e[:, 1:], src[:, 1:, None], diffs[:, 1:, None],
                        n_norm[..., None], rate[..., None]], -1)
        return self.head(torch.cat([h[:, :-1], qv], -1)).squeeze(-1)
