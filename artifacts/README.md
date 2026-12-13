# Artifacts

Reports behind every number in the README and `docs/`. Each one was produced by a script in `scripts/`
under the rules in [`parity/CONTRACT.md`](parity/CONTRACT.md). They are kept, including the runs that
lost, so results can be checked and reproduced.

## Start here

- [`parity/scoreboard.md`](parity/scoreboard.md): Keel-3 against the parity gates on every held-out suite.
- [`parity/pro/MODEL_CARD.md`](parity/pro/MODEL_CARD.md), [`parity/pro/di-results.md`](parity/pro/di-results.md):
  Keel-Pro on the Decision Index. Predictions are on Hugging Face: `neerumsr/keel-pro-di-results`.
- [`parity/tokens/report.md`](parity/tokens/report.md): LLM tokens saved with Keel on agent decision workloads.

## Layout

- `keel-*-report.{md,json}`, `keel-vs-jev.*`, `keel-on-off-report.*`: Keel-2 era evals (`npm run keel:bench`,
  `scripts/keel-ab.ts`, `scripts/compare-jev.ts`).
- `hypothesis-fixtures.json`: TS/Python parity fixtures used by CI.
- `ab-cache/`, `parity/*/llm-cache/`, `parity/tokens/cache/`: cached LLM responses, so the A/B and
  token reports rerun without API keys.
- `parity/blind/`, `parity/blind-c/`: held-out suites and their results. Training code never reads these.
- `parity/t1-*.md`, `parity/t2-*.md`, `parity/train-*.md`, `parity/candidates.md`: per-iteration
  training logs for the Keel-3 student (t1) and larger/teacher (t2) lines.
- `parity/jev/`, `parity/msd1/`: wire audits and vendor-reported comparisons. No live Jev or MSD1 call
  was made; see each file for sources.
- `parity/public/`: Keel on 18 public datasets.
- `parity/pro/`: Keel-Pro data, eval method, training notes and serving notes.
- `parity/licenses.md`, `parity/oss-audit.md`: dataset/weight licenses and the pre-release audit.
