# Unseen-domain benchmark

144 decisions in 12 domains that no decision model has trained on, because we made the domains up. Each case is a
fictional rulebook (a beekeeping co-op's hive code, a rail branch's signalling module, a vet formulary with invented
drugs) plus a situation, and one typed question whose answer follows only from that text. The point is to measure what
a decision model does when the format is familiar but the content is new, which is what an agent actually sends it.

- Cases: [`bench/unseen/cases.jsonl`](../bench/unseen/cases.jsonl), frozen at sha256
  `605d19359ba0c1df533006c1ac31462a66513518e4596efe7ff1ecf7696e17e9`. Every result file records the hash it ran on.
- Domains and why each is out of distribution: [`bench/unseen/DOMAINS.md`](../bench/unseen/DOMAINS.md).
- Runner: [`scripts/unseen-bench.mjs`](../scripts/unseen-bench.mjs). It works against any System One endpoint.
- Every prediction: [`bench/unseen/results/`](../bench/unseen/results/).

## Leaderboard

All rows were measured on one machine (RTX 5090, 32 GB) on 2026-12-13, through a local Keel server, sequentially, one
model on the GPU at a time. Accuracy is the share of the 144 questions answered right (top choice, top score level, or
P(yes) on the right side of 0.5). Chance is **34.9%**.

| # | Model | Size | Accuracy (95% CI) | choice | yes/no | score | hard | ECE ↓ | Brier ↓ | Median ms |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | Keel-Pro (`decider-pro-1.0.0`) | 27B, 4-bit + LoRA | **85.4** (78.7–90.3) | 84.7 | 93.8 | 70.8 | 79.1 | 0.076 | 0.199 | 323 |
| 2 | karpo-decision-9B (via `decider-upstream`) | 9B | **84.7** (78.0–89.7) | 87.5 | 87.5 | 70.8 | 74.4 | **0.057** | **0.178** | **55** |
| 3 | karpo-decision-2B (via `decider-upstream`) | 2B | 66.7 (58.6–73.8) | 66.7 | 70.8 | 58.3 | 46.5 | 0.094 | 0.372 | 32 |
| 4 | karpo-decision-0.8B (via `decider-upstream`) | 0.8B | 58.3 (50.2–66.1) | 61.1 | 60.4 | 45.8 | 41.9 | 0.143 | 0.464 | 32 |
| 5 | Keel lexical judge (`decider-1.2.0`) | rules | 36.8 (29.4–44.9) | 33.3 | 50.0 | 20.8 | 27.9 | 0.188 | 0.624 | 1 |
| 6 | Keel-Lite (`decider-3.0.0`) | 13M, CPU | 30.6 (23.6–38.5) | 19.4 | 50.0 | 25.0 | 20.9 | 0.043 | 0.568 | 19 |

Columns: *choice*, *yes/no* and *score* are accuracy by question type (72, 48 and 24 questions); *hard* is accuracy on
the 43 cases tagged hard (version conflicts, exceptions, unit arithmetic, tie-breaks, distractor facts). ECE is expected
calibration error over 10 bins of the top answer's probability; Brier is the multi-class Brier score per question.
Latency is wall clock per request from the client, through Keel.

## What the numbers say

- **Keel-Pro and karpo-decision-9B are tied.** They disagree on 23 cases: Keel-Pro alone is right on 12, Karpo-9B alone
  on 11. That difference is noise at n = 144. Karpo-9B gets there with a third of the parameters, a sixth of the
  latency and better calibration, so on this benchmark it is the better model to deploy.
- **Size matters a lot below 9B.** Karpo drops from 84.7 (9B) to 66.7 (2B) to 58.3 (0.8B), and most of the drop is on hard cases.
- **Keel-Lite cannot read a rulebook.** It is a 13M-parameter cross-encoder built for short intents (routing a ticket,
  gating a shell command), and here it is at chance. Its low ECE is not a virtue: it is unsure about everything, and is
  correctly unsure. This is the case for [`decider-upstream`](upstream.md) and the confidence gate: let the small model
  answer what it is sure about and send the rest up.
- **This does not contradict the Decision Index.** On DI (multi-question requests, many formats), karpo-decision-9B
  scores about 8 points above Keel-Pro on our dev sample. This benchmark is single-question and reading-heavy, which
  suits Keel-Pro's one-question-per-pass design. See [Why our 27B ties a 9B](postmortem.md).

## How the cases were made, and their limits

- An LLM agent wrote the cases from a spec: fictional organisations, gold derivable from the text alone, 6 choice /
  4 yes/no / 2 score per domain, 30/40/30 easy/medium/hard, gold positions spread across options. A validator checked
  structure, id uniqueness, option counts and balance (choice gold position 14/22/23/13 across indices 0–3; yes/no
  gold 24 true / 24 false).
- A second, separate agent answered all 144 cases **without** the gold or rationales. It agreed with the gold on
  144/144 and flagged 2 cases as possibly readable two ways; we read both and kept them (the wording supports one answer).
- That check rules out mislabelled gold, not every bias. Cases written by an LLM may suit LLM-style readers, and 144 cases
  give confidence intervals of about ±6 points. Treat differences under about 8 points as ties.
- No model in this table was trained or tuned on these cases. Keel's training and data-generation code never reads
  `bench/`.

## Run it yourself

```bash
npm run dev                                   # Keel on 127.0.0.1:8080; set KEEL_RATE_PER_MINUTE=0 for benchmarking
export KEEL_TOKEN=$(npm run -s keel:token)
node scripts/unseen-bench.mjs --name keel-lite-3.0.0 --url http://127.0.0.1:8080/api/v1/systemone \
  --model decider-3.0.0 --token-env KEEL_TOKEN
node scripts/unseen-bench.mjs --board          # print the table from bench/unseen/results/*.json
```

The runner sends each case's `request` exactly as stored, plus `model` if you pass `--model`. It works against any
System One endpoint: Keel, karpo-decision's server directly (`--url http://127.0.0.1:18440/v1/systemone`), or a hosted
service (`--header "api-key: …"` or `--token-env`).

## Submit a result

Open a pull request that adds `bench/unseen/results/<your-model>.json`, as written by the runner, unchanged. Say in the
description what hardware it ran on and where the weights or endpoint can be reached. We rerun open-weight entries
before merging. Rules:

1. Run on the frozen file (the runner records its sha256; rows with another hash are not shown).
2. No training, tuning, prompt search or few-shot examples drawn from these cases.
3. One submission per model version. Report what you got, including bad runs.
