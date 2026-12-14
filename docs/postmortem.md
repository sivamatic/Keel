# Why our 27B ties a 9B (and loses on the Decision Index)

Keel-Pro is a Qwen3.5-27B LoRA. karpo-decision-9B, an Apache-2.0 model from MachinePulse built on Qwen3.5-9B, beats it by
about 8 points on the Decision Index and ties it on our own unseen-domain benchmark while answering 6× faster. This
page is what we learned from taking both apart. We publish it because the reasons are useful to anyone training a
decision model, and because the honest version of our story is more useful than the flattering one.

Numbers marked **vendor-reported** come from MachinePulse's
[blog](https://karpo.ai/blog/karpo-decision-31b) or from Geuter et al.,
[Releasing the Inner Jev](https://arxiv.org/abs/2610.17205); we did not reproduce them. Everything else we measured on
one RTX 5090.

## The scoreboard

| | karpo-decision-9B | Keel-Pro (27B) | Source |
|---|---|---|---|
| DI 0.3, our 1,633-row dev sample | **69.97** | 62.06 | measured |
| DI 0.3, 7 dev benchmarks absent from our training pool | **54.0** | 44.4 | measured |
| [Unseen-domain benchmark](unseen-bench.md), 144 cases | 84.7 | 85.4 | measured; a tie (12 vs 11 discordant cases) |
| Calibration on the unseen benchmark (ECE / Brier) | **0.057 / 0.178** | 0.076 / 0.199 | measured |
| Median latency per request | **55 ms** | 323 ms | measured, unseen benchmark, through Keel |
| DI public index | 69.9 | 62.73 | vendor-reported / measured (full suite) |

Our Karpo-9B dev number (69.97) matches the vendor-reported public number (69.9), which is why we trust the dev sample
as a comparison.

The two results are consistent. DI is mostly **multi-question requests in dozens of formats** (one ACOS request has
58 fields on average). Our benchmark is **one question per request over a long, novel text**. Keel-Pro asks one
question per pass and reads well; Karpo answers every question of a request in one pass and has seen far more formats.

## What we got wrong, ranked

Estimated contributions are our judgment from the evidence, not ablations.

### 1. Data breadth and how we picked checkpoints (most of the gap)

- Our pool was 373k single-question rows from about 30 DI-family train splits plus 9 synthetic generators. Where a train
  split did not exist we wrote synthetic data, and for three benchmarks it was measurably off-distribution:
  karpo-decision-**0.8B** beats our 27B on cfcolor (69.7 vs 6.1), PhishNChips (90 vs 45) and SATA (41.7 vs 6.3).
- We chose every checkpoint and soup (it7, it8, soup78) on holdouts **from the same families we trained on**. That
  rewards learning formats, not skills. MachinePulse describes selecting on a 6:4 mix of the public suite and an internal
  set of unseen domains, and shows a run where the public score rose while the unseen score fell
  (vendor-reported). We had no unseen gate at all.
- The closest public recipe, DecisionBank (Geuter et al., vendor-reported), mixes 79 public tasks capped per task,
  human-vote items, LLM-written items and programmatic items, with teacher soft labels mixed 50/50 with gold. Its public
  release is 625k rows from 98 families in 22 languages.

### 2. One question per pass (accuracy on multi-field requests, and all of the latency)

- Keel-Pro renders one causal prompt per question and reads a letter from the full LM head. A request with 30 questions
  is 30 passes over the same state.
- Karpo puts the state and every question in one sequence, previews the questions **before** the state so the causal
  layers read it knowing what will be asked, makes the full-attention layers bidirectional, and reads each question's
  answer from a dedicated 255-code head normalized over that question's options only.
- Small per-question errors compound on many-field requests: on ACOS our per-field accuracy was 0.940 against Karpo's
  0.996. On select-all-that-apply questions we picked the first option 81% of the time against a gold rate of 60%.
  Those are format priors, not reasoning failures.
- Geuter et al. report that bidirectional attention alone makes little difference (vendor-reported). The joint layout
  is what matters.

### 3. Full fine-tune against 4-bit QLoRA (smaller than you would think)

- Karpo's released weights differ from the base everywhere, including embeddings and norms, with high-rank deltas
  (90% of the delta energy needs about 1,600–1,750 of 4,096 ranks in the 9B). That is full-parameter training.
- Keel-Pro is NF4 QLoRA at rank 32 on one 32 GB GPU.
- This matters less than it sounds: Geuter et al. find LoRA ranks 16–128 equivalent and get +9.4 points from LoRA alone
  at 31B (vendor-reported). Full fine-tuning helps most at 0.8B–2B.

### 4. Smaller items

- **Order augmentation.** Karpo shuffles options every epoch except when shuffling would change meaning ("all of the
  above", ordered scales, options named in the question). We shuffled half the time without those guards.
- **Long inputs.** Karpo splits an over-long request by halving its questions and never truncates. We dropped long rows
  at 4–5k tokens in training.
- **Distillation.** We tried distilling Karpo-9B into a 0.8B through our one-question letters format. Agreement with the
  teacher stopped at about 0.70 whether we used 41k or 359k rows. A student cannot copy a teacher through a different
  interface.

## What we are doing about it

1. **Use the better model.** Keel now forwards to any System One server under the `decider-upstream` pin, so you can run
   karpo-decision behind Keel's key, switch, MCP tools and UI today. See [Upstream backend](upstream.md).
2. **Measure on unseen domains first.** The [unseen-domain benchmark](unseen-bench.md) is public, frozen by hash, and
   open to submissions. Any future Keel model gets promoted on it, not on in-family holdouts.
3. **Stop the 27B single-question line.** It costs 6× the latency for no accuracy gain on unseen domains and a loss on
   DI. Keel-Pro stays published, with every DI answer
   ([neerumsr/keel-pro-di-results](https://huggingface.co/datasets/neerumsr/keel-pro-di-results)), as a documented
   baseline.
4. **Compete where we can win honestly.** Keel's job is the layer around the model: local-only, a shared on/off
   switch, a confidence gate that defers to an LLM, drop-in compatibility with the Jev and Microsoft-Decision-1 clients,
   and MCP for every coding agent. A small CPU model that is right when it is sure, plus an open-weight model for the
   rest, is a better product than a large model we would have to keep chasing.

## Reproduce

- Unseen benchmark: `node scripts/unseen-bench.mjs` (see [Unseen-domain benchmark](unseen-bench.md)); every prediction
  is in `bench/unseen/results/`.
- DI dev numbers: Keel-Pro's are in [Keel-Pro](keel-pro.md) and `artifacts/parity/pro/di-results.md`. The
  karpo-decision dev runs used the same 1,633-row sample and scorer (`scripts/di/score_sample.py`) with karpo's own
  `DecisionIndexEngine`; we have not published those raw outputs.
- karpo-decision code: [machinepulse-ai/karpo-decision](https://github.com/machinepulse-ai/karpo-decision); weights:
  [MachinePulseAI on Hugging Face](https://huggingface.co/MachinePulseAI).
