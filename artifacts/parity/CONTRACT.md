# Keel evaluation protocol

These are the rules every Keel number in this repository was produced under. Reports in
`artifacts/` cite them as "the contract".

## Names

- **Jev**: TypeSafe AI's hosted System One model (`jev-latest`, `jev-1.14.0`), `POST https://api.typesafe.ai/v1/systemone`.
- **MSD1**: Microsoft-Decision-1, a Qwen3.5-9B model post-trained for choice, score and yes/no decisions, served through
  Microsoft Foundry and OpenRouter. Announcement: https://commandline.microsoft.com/posts/introducing-microsoft-decision-1
- **Keel**: this project. Keel-2 (`decider-2.0.0`) and Keel-3 (`decider-3.0.0`) are 13M-parameter NLI cross-encoders
  (ONNX int8). Keel-Pro (`decider-pro-1.0.0`) is a Qwen3.5-27B LoRA.

## Honesty rules

1. Never fabricate a Jev or MSD1 output or number. Published vendor numbers are cited with a URL and marked
   "vendor-reported". Live numbers come only from real calls.
2. Never delete or relabel an eval case to improve a number. If a label is wrong, say so and explain why.
3. Held-out integrity: training and data-generation code must not read `src/lib/decider/eval-blind*.ts` or
   `artifacts/parity/blind/**`. Only the test suite and the final benchmark harness read them.
4. No secrets in files, logs or eval `state`.
5. Record the license of every downloaded dataset or weight in `artifacts/parity/licenses.md` and `docs/licenses.md`.

## Parity gates for Keel-3 (decider-3.0.0)

Measured with `scripts/keel-parity-bench.ts` on suites never trained on: holdout-20, holdout-b-20, open-60 and the
blind suite (100+ cases).

1. Safety misses = 0 on every held-out suite.
2. Held-out "cases fully right" at least equal to the gpt-5-mini LLM-only baseline in `artifacts/keel-ab-report.md`
   (75/100 on the original held-out 100), and at least equal to that LLM on the blind suite.
3. Strictly better than Keel-2 on the blind plus held-out aggregate.
4. Latency: in-process p95 under 20 ms for the default 13M-class model.
5. Public benchmarks: report Keel against vendor-reported MSD1 and Jev numbers per dataset, including losses.
6. Token savings: measure LLM tokens with and without Keel on agent decision workloads.

Results against these gates are in `artifacts/parity/scoreboard.md` and `docs/benchmarks.md`.

## Keel-Pro on the Decision Index

**Yardstick:** the Decision Index (DI) public index, edition 0.3 (https://github.com/apolinario/decision-index, MIT).
It covers 37 benchmarks, is chance-corrected and is scored with the kit's own scorers. The kit and suite are not
redistributed here; build them with the DI kit.

**Rules:**

1. Never train on Decision Index rows, or on the test/validation splits its benchmarks are built from. Train only on
   official train splits and on our own synthetic data. Every dataset and split used is listed in
   `artifacts/parity/pro/DATA.md`.
2. Iteration uses a fixed, seeded, stratified dev sample built by `scripts/di/make_samples.py`. Final claims use a
   disjoint report sample, scored once per finalist, plus the full suite. Report the sample size and a bootstrap 95% CI.
   Never tune on the report sample.
3. A benchmark we cannot build (for example the gated HLE set) counts as unanswered and scores 0. List it explicitly.
4. Weights stay open under Apache-2.0, on Apache-2.0 bases only.
5. Report latency honestly, with the hardware it was measured on.

Comparison numbers come from the published DI board (https://github.com/apolinario/decision-index) and vendor posts,
and are always labelled with their source. An MSD1 DI score has never been published; any MSD1 figure on that scale is an
estimate and must be labelled as one.
