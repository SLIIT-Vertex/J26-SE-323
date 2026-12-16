# Knowledge tracing - evaluation record

> **Warning: this file is hand-merged.** Running `python -m scripts.evaluate_all --out
> ../research/evaluation.md` overwrites it with that run alone and **loses the "previous (v2
> model, old planner)" column**. To refresh the figures, run `evaluate_all` *without* `--out`,
> which prints the report, and merge the new numbers in by hand. Note that every run of
> `evaluate_all` also rewrites `selection_eval.json`.

Run at 2026-12-12 06:21 UTC. Reproduce with `python -m scripts.evaluate_all --seeds 11,22,33,44,55`.

**Current** figures come from:

- **Model:** the v3 knowledge-tracing model, `mindbridge_dkt_mixed_v3.pt` (`dkt-v3.0-549bf0bf`). Its head also sees the in-skill answer count and correct rate.
- **Planner:** the revised paper planner. Verification is gated on game accuracy and paper evidence (`_needs_verification`), capped at the 3 highest-mastery eligible skills, and chosen before the weak-list top-up, so the top-up cannot take them.

**Previous (v2 model, old planner)** figures are the run of 2026-10-15 18:31 UTC:

- **Model:** `mindbridge_dkt_v2_best.pt` (`dkt-v2.1-e7824aaa`).
- **Planner:** the earlier planner. No cap on verification, and the top-up ran first.

They are kept here so the change is visible.

## 1. Model reproduces the training notebook

| | Result |
|---|---|
| Current (v3, golden fixture from the Kaggle notebook) | PASS - 19 passed |
| Previous (v2 model, old planner) | PASS - 17 passed |

The two extra tests check that a checkpoint loads into the class it was trained with (v3 or v2, chosen from `head.0.weight`) and that a non-model file is refused.

## 2. Paper selection: knapsack vs greedy

5 seeds (11, 22, 33, 44, 55), 100 simulated students each, question pool of 328 questions from the database. Values are mean (sd, min to max) over the seeds.

This comparison does **not** use the trained model. `scripts/eval_selection.py` gives each simulated student made-up mastery values and item probabilities, so the changes below come from the **planner** change alone.

| Measure | Knapsack, current | Knapsack, previous (v2 model, old planner) | Greedy, current | Greedy, previous (v2 model, old planner) |
|---|---|---|---|---|
| total value | 6.033 (sd 0.145, 5.891 to 6.227) | 6.231 (sd 0.125, 6.097 to 6.367) | 5.357 (sd 0.121, 5.235 to 5.493) | 5.498 (sd 0.104, 5.371 to 5.636) |
| questions | 19.99 (sd 0.01, 19.98 to 20.00) | 20.00 (sd 0.00, 19.99 to 20.00) | 18.89 (sd 0.13, 18.75 to 19.05) | 18.82 (sd 0.09, 18.72 to 18.94) |
| weak + unknown share | 0.856 (sd 0.003, 0.853 to 0.861) | 0.777 (sd 0.014, 0.762 to 0.797) | 0.846 (sd 0.008, 0.836 to 0.855) | 0.766 (sd 0.013, 0.750 to 0.783) |
| weak skills covered | 0.518 (sd 0.028, 0.486 to 0.560) | 0.470 (sd 0.023, 0.443 to 0.503) | 0.500 (sd 0.028, 0.462 to 0.540) | 0.453 (sd 0.024, 0.424 to 0.490) |
| verify skills covered | 1.000 (sd 0.000, 1.000 to 1.000) | 0.747 (sd 0.024, 0.725 to 0.783) | 1.000 (sd 0.000, 1.000 to 1.000) | 0.742 (sd 0.025, 0.719 to 0.780) |
| minutes | 31.05 (sd 0.28, 30.70 to 31.44) | 31.43 (sd 0.33, 31.06 to 31.95) | 25.79 (sd 0.36, 25.30 to 26.16) | 25.80 (sd 0.36, 25.27 to 26.25) |
| run time (ms) | 80.9 (sd 22.2, 56.3 to 115.8) | 64.8 (sd 8.2, 56.2 to 74.7) | 1.3 (sd 0.1, 1.1 to 1.4) | 1.3 (sd 0.1, 1.2 to 1.4) |

| | Current | Previous (v2 model, old planner) |
|---|---|---|
| Value gain of knapsack over greedy | 12.62 % (sd 0.64, 11.89 to 13.65) | 13.33 % (sd 0.63, 12.84 to 14.34) |
| Students where knapsack was better, per 100 | 98.0 (sd 1.6, 96.0 to 100.0) | 98.4 (sd 0.9, 97.0 to 99.0) |
| Students where knapsack was worse than greedy | 0 of 500 | 0 of 500 |

The selector returns the better of the two papers, so "worse" must be 0. Raw numbers per seed are in `selection_eval.json`, which holds the current run.

Reading the change:

- **Verify skills covered is now 1.000.** With at most 3 verify skills and up to 2 questions each, every verify skill fits in the strong part of the paper (6 of 20 questions). Before, verification had no cap and about a quarter of the eligible skills did not fit.
- **Weak + unknown share rose** from 0.777 to 0.856, and weak-skill coverage from 0.470 to 0.518. Fewer verification questions leave more of the paper for teaching.
- **Total value fell slightly** (6.231 to 6.033) because fewer questions carry the ×3 verification boost.

## 3. Paper penalty sensitivity

Mastery is recomputed with a paper penalty of 0.0, 0.08 and 0.12 (threshold 0.05).

| | Current (v3) | Previous (v2 model, old planner) |
|---|---|---|
| 3 golden histories: largest change in any skill | 0.016 | 0.039 |
| 100 simulated students (30% paper answers), change in mastery: median / 95th percentile / max | 0.009 / 0.020 / 0.034 | 0.041 / 0.071 / 0.115 |
| Values above the 0.05 threshold | 0 of 1948 (0.00%) | 610 of 1948 (31.31%) |

With the v3 model the constant paper penalty (0.08) is a safe simplification: no skill value moves by more than 0.034. Under the previous model it was not safe (31% of values moved by more than 0.05).

## 4. How optimistic is the model?

Mastery of 1000 simulated children with 1 correct answer out of 6 in one skill:

| | min | median | max |
|---|---|---|---|
| Current (v3, `dkt-v3.0-549bf0bf`) | 0.198 | 0.287 | 0.436 |
| Previous (v2 model, `dkt-v2.1-e7824aaa`) | 0.160 | 0.261 | 0.374 |

The v3 model is slightly *less* pessimistic about a child with 1 out of 6 (median 0.287 vs 0.261). The values are still well below 0.5, but not near 0. Do not read them as "this share of questions will be right" for a real child.

## 5. Numbers that come from outside this repository

| Figure | Where it comes from |
|---|---|
| Model AUC on held-out students | Kaggle training notebook, v3 training run (`research/knowledge-tracing/results_mixed_v3.json`): AUC 0.7258 on real students (ASSISTments 2012 and Junyi Academy, mathematics skills only) and 0.737 on the calibrated simulator |
| Handwriting accuracy, hand-over rate | benchmark_vision.py on labelled photos (not yet collected) |
| Mastery vs real paper accuracy | real children's paper results (not yet collected) |

See `docs/bhs-kt/LIMITATIONS.md` before quoting any of these.
