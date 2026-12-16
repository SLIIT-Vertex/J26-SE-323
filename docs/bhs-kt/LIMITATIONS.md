# Limitations of the bilingual hybrid-state knowledge tracing component

Read this before quoting any number from the evaluation. Each item says what is true today and
what would change it.

## What was and was not tested

| Area | Status |
|---|---|
| Model weights reproduce the training notebook outputs | Verified exactly (golden test; fixture exported from the Kaggle notebook for the v3 model, `mindbridge_dkt_mixed_v3.pt`). Previously: the Colab notebook, v2 model |
| Paper selection (knapsack vs greedy) | Measured on simulated students and the real question bank (`scripts/evaluate_all.py`) |
| Paper PDF, QR codes, corner markers, self-check | Tested on generated PDFs and synthetic photos |
| Photo alignment and cropping | Tested on **synthetic** photos (rotation, perspective, blur, shadow) - **no real phone photos of a printed, hand-written paper yet** |
| Marking (rules, blind reading, review policy) | Tested with a scripted reader (mock) and an offline fake Gemini server - **never with real Gemini output on real handwriting** |
| Full journey (diagnostic paper -> game -> photo -> marking -> mastery -> next paper) | `tests/knowledge_tracing/test_end_to_end.py`, with the mock reader |

## Model

1. **Real training data covers only part of the problem.** The model is trained on 2,064,193
   real answers from ASSISTments 2012 and Junyi Academy (12,437 students), plus 1,166,108
   answers from 6,000 learners of a simulator calibrated against that real data (sd_ability 1.00,
   sd_skill 0.85, seed 7). Test AUC is 0.7258 on held-out
   real students, against 0.6695 for the strongest leak-free baseline
   (`research/knowledge-tracing/results_mixed_v3.json`).
   What this does NOT cover:
   - only 9 of the 30 skills have real data, and all 9 are mathematics;
   - the learners are US middle-school and Taiwanese primary students, not Sri Lankan Grade 5
     children;
   - no public dataset contains printed-paper answers, so the paper-versus-digital effect is
     validated only in simulation;
   - the remaining 21 skills rest entirely on the calibrated simulator.

   Previously: the model was trained on simulated data only, and any quoted AUC described how well
   it learned its own simulator.
2. **Mastery is still fairly high for a child who gets almost everything wrong.** For 1000
   simulated children with 1 correct answer out of 6 in one skill, mastery was min 0.198,
   median 0.287, max 0.436 with the v3 model (seed 11; `scripts/optimism_check.py`). Previously,
   with the v2 model: min 0.160, median 0.261, max 0.374. It is not above 0.5, but it is not near 0
   either. Do not read 0.29 as "29% of questions will be right" for a real child.
3. **Paper answers carry no time or hints (resolved with the v3 model).** A constant penalty
   (0.08) is used. With the v3 model (`mindbridge_dkt_mixed_v3.pt`), setting the paper penalty to
   0.0, 0.08 or 0.12 moves no skill value by more than 0.034: on 100 simulated students (30%
   paper answers) the change was median 0.009, 95th percentile 0.020, max 0.034, and 0% of skill
   values moved by more than the 0.05 threshold. On the 3 golden histories the largest change was
   0.016 (seed 11; `penalty_sensitivity --students 100`; `research/evaluation.md`, 2026-12-12).
   The constant is now a safe simplification.
   Previously, with the v2 model (`mindbridge_dkt_v2_best.pt`), the change was median 0.041,
   95th percentile 0.071, max 0.115, 31.3% of skill values moved by more than 0.05, and the golden
   histories moved by up to 0.039. The simplification was not safe then.
4. **Mastery is the probability of a correct answer to a medium paper question**, and is `null`
   for a skill with fewer than 3 answers. A skill with few answers is "unknown", not "weak".
5. **History cap of 140 answers.** Older answers are dropped.

## Paper selection

6. **The 70/30 split depends on the question bank.** With a small bank, or after a child has
   answered most questions of a skill in the game (the paper avoids repeats), the paper cannot
   reach 70% weak - the end-to-end test shows this with a 6-question-per-skill bank. Roughly 25
   questions per skill is needed for the split to hold week after week.
7. **Time estimates are guesses.** Paper time per question is estimated from game times; no
   paper timing has been measured.
8. **Difficulty is the question's label** (easy/medium/hard); it is not learned from answers.

## Reading and marking

9. **Handwriting is read by a general vision model.** Accuracy on Sinhala/Tamil children's
   handwriting has not been measured. `scripts/benchmark_vision.py` is ready; it needs labelled,
   consented photos.
10. **Starting values, not tuned values:** blur limit 2.0, near-miss similarity 0.80, reader
   confidence floor 0.60, the unit and negator tables. They must be tuned on the benchmark.
11. **Hand-over rate is unknown.** The policy sends a question to the parent only when the reader
    cannot decide. How often that happens on real photos is not measured.
12. **One reader at a time.** Two real readers are written: Gemini (`vision/gemini.py`) and
    OpenAI-compatible (`vision/openai.py`), chosen with `VISION_PROVIDER`. A second opinion from
    another reader is supported (`VISION_SECOND_PROVIDER`) but is off by default. Neither reader
    has been measured on real handwriting (see 9). Previously: the OpenAI-compatible reader was
    not written.
13. **Pages left at "grading" by a restart are marked again at startup.** Marking runs inside the
    server process, so after a restart every page still in "grading" is set back to "uploaded"
    and marked again. With several server workers, one worker restarting would reset pages that
    another worker is still marking.

## Privacy and operation

14. **Photo deletion is not scheduled (unverified).** `scripts/delete_old_photos.py` must be run
    daily (cron / Task Scheduler). Nothing in the repository schedules it; whether it is scheduled
    on a server outside the repository has not been checked. Until it runs, expired photos are
    never *served* (410) but the files remain on disk.
15. **No authentication.** Access checks (parent <-> child) belong to the platform team's login
    work; endpoints here trust the `learner_id`.
16. **The report is the one place the answer key leaves the server** (by decision): correct
    answers appear in a separate list, only for questions the child got wrong or left blank.
17. **Pictures sent to Gemini** leave the system. Using a paid key (no training on inputs) and
    parental consent are needed before real children use it.

## Connection with the game

The game (gamified module) has its own questions, so its answers are saved with a skill and a
difficulty instead of a bank question (`POST /attempts` accepts either form, and
`scripts/ingest_game_evidence.py` reads the game's outbox). The contract and what the game still has
to provide are in `GAME_INTEGRATION.md`. Until that is done:

18. **Game answers reach the model only from a consented pilot.** The game releases an answer
    (`model_ingestion_eligible: true`) only when the episode ran in the `pilot` environment and the
    learner has a granted, unexpired research consent on record (`_model_eligible` in
    `gamification/application/engine/area_flow.py`). Development and test answers are never
    released, and the reader respects that; a local trial is possible with `--include-development`.
    The pilot questions are still unreviewed drafts. Previously: every record the game wrote was
    marked `model_ingestion_eligible: false`, so no game answer could reach the model.
19. **Game questions cover 14 of the 30 skills.** `shared/game_skill_map.json` maps 145 game items
    to APT-DIR, APT-PAT, LAN-BIL, LAN-CMP, LAN-ORT, LAN-WRT, MAT-FRC, MAT-GEO, MAT-LEN, MAT-MAS,
    MAT-MON, MAT-NUM, MAT-OPS and MAT-TIM. The other 16 skills get no game evidence, so their
    mastery stays unknown or comes from paper only. Previously: only one skill had game questions
    (fractions, Grade 5, Sinhala).
20. **The game's skill crosswalk is a draft.** All 548 rows have status `draft`
    (`data/gamification/skill-catalogue-review/v1/universal-skill-crosswalk.jsonl`, recounted
    2026-12-12). Together with the item map in 19 it reaches 25 of the 30 skills; the five
    aptitude skills APT-LOG, APT-REL, APT-SPA, APT-VIS and APT-WRD cannot receive game evidence.
    The reader refuses any record whose skill disagrees with the crosswalk.
21. **A game answer has no bank question.** It cannot exclude a question from the next paper (the
    "not answered in the last 30 days" rule works for paper questions only), but it does count
    towards each skill's game activity, which decides which skills are eligible for verification
    on paper. Verification is now capped at 3 skills: among the skills that pass the
    game-accuracy check, the 3 with the highest mastery are verified
    (`04_PAPER_GENERATOR.md`, section 2.1a).
22. **Game difficulty is the game's own label, coarsened.** Each game skill's own level is mapped
    to easy, medium or hard (`evidence_difficulty`): in-between or wide levels become medium, and
    a skill with no level of its own gets medium, marked `default_unlabelled`. The hint count is
    always 0, because the game only sends answers given without help. Previously: the game sent a
    fixed "easy" for every answer.

23. **One shared development learner.** Until there is a login, the game and the practice screens
    use one fixed learner (`00000000-0000-4000-8000-000000000721`, set by
    `VITE_MOBILE_LEARNING_LEARNER_ID`). Everyone using a development build is the same learner, so
    data from several children would be mixed. This must be replaced by the signed-in child's id
    before real use. The earlier "who is learning" picker was removed for this reason.

## Not done in this component

- The game side of the connection (see `GAME_INTEGRATION.md`).
- Per-question time on paper.
- Checking model mastery against real paper accuracy.

## How to reproduce the numbers

```
cd backend
.venv\Scripts\python -m scripts.evaluate_all --seeds 11,22,33,44,55
.venv\Scripts\python -m pytest tests\knowledge_tracing\test_end_to_end.py
```

`evaluate_all` prints its report. Merge the new figures into `research/evaluation.md` by hand. Do
not pass `--out ..\research\evaluation.md`: it overwrites that file and loses its "previous (v2
model, old planner)" column (see the warning at the top of that file). Every run also rewrites
`research/selection_eval.json`.
