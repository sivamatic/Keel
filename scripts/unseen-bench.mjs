#!/usr/bin/env node
// Runs bench/unseen/cases.jsonl against any System One endpoint and writes one results file.
//
//   node scripts/unseen-bench.mjs --name keel-lite --url http://127.0.0.1:8080/api/v1/systemone \
//        --model decider-3.0.0 [--token-env KEEL_TOKEN] [--header "api-key: ..."] [--note "..."]
//   node scripts/unseen-bench.mjs --board          # rebuild the leaderboard table from bench/unseen/results/*.json
//
// The request sent is exactly the case's `request` plus `model` (when given). Nothing about the gold answer is sent.
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const BENCH = join(ROOT, "bench", "unseen");
const CASES = join(BENCH, "cases.jsonl");
const RESULTS = join(BENCH, "results");

function arg(name, fallback) {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : fallback;
}

export function loadCases() {
  const raw = readFileSync(CASES);
  const cases = raw.toString("utf8").split(/\r?\n/).filter(Boolean).map((l) => JSON.parse(l));
  return { cases, sha256: createHash("sha256").update(raw).digest("hex") };
}

/** One case's prediction, correctness, top-answer confidence and Brier term, from a System One answer. */
export function scoreCase(c, answer) {
  const q = c.request.questions.answer;
  if (!answer || typeof answer !== "object") return { ok: false, error: "no answer" };
  if (c.kind === "noul") {
    const p = Number(answer.noul);
    if (!Number.isFinite(p)) return { ok: false, error: "no noul" };
    const y = c.gold === true ? 1 : 0;
    const pred = p >= 0.5;
    return { ok: true, pred, correct: pred === c.gold, conf: Math.max(p, 1 - p), brier: (p - y) ** 2 };
  }
  const keys = c.kind === "choice" ? Object.keys(q.criteria) : q.criteria.map((_, i) => String(i));
  const probs = answer.probabilities ?? {};
  const ps = keys.map((k) => Number(probs[k] ?? 0));
  const total = ps.reduce((a, b) => a + b, 0);
  if (!(total > 0)) return { ok: false, error: "no probabilities" };
  const norm = ps.map((p) => p / total);
  const top = norm.indexOf(Math.max(...norm));
  const goldIndex = c.kind === "choice" ? keys.indexOf(c.gold) : Number(c.gold);
  const brier = norm.reduce((s, p, i) => s + (p - (i === goldIndex ? 1 : 0)) ** 2, 0);
  const out = { ok: true, pred: c.kind === "choice" ? keys[top] : top, correct: top === goldIndex, conf: norm[top], brier };
  if (c.kind === "score") {
    out.within1 = Math.abs(top - goldIndex) <= 1;
    const expected = Number.isFinite(Number(answer.score)) ? Number(answer.score) : norm.reduce((s, p, i) => s + i * p, 0);
    out.absError = Math.abs(expected - goldIndex);
  }
  return out;
}

/** Expected calibration error over 10 equal-width confidence bins. */
export function ece(rows, bins = 10) {
  const scored = rows.filter((r) => r.ok);
  if (!scored.length) return null;
  let total = 0;
  for (let b = 0; b < bins; b++) {
    const lo = b / bins;
    const hi = (b + 1) / bins;
    const inBin = scored.filter((r) => r.conf > lo - (b === 0 ? 1e-9 : 0) && r.conf <= hi);
    if (!inBin.length) continue;
    const acc = inBin.filter((r) => r.correct).length / inBin.length;
    const conf = inBin.reduce((s, r) => s + r.conf, 0) / inBin.length;
    total += (inBin.length / scored.length) * Math.abs(acc - conf);
  }
  return total;
}

const pct = (n, d) => (d ? Math.round((1000 * n) / d) / 10 : null);
const quantile = (xs, q) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[Math.min(s.length - 1, Math.floor(q * s.length))] : null;
};

export function summarize(cases, rows) {
  const group = (key) => {
    const out = {};
    cases.forEach((c, i) => {
      const k = c[key];
      out[k] ??= { n: 0, correct: 0 };
      out[k].n++;
      if (rows[i].correct) out[k].correct++;
    });
    for (const v of Object.values(out)) v.accuracy = pct(v.correct, v.n);
    return out;
  };
  const scoreRows = rows.filter((r, i) => cases[i].kind === "score" && r.ok);
  const ok = rows.filter((r) => r.ok);
  return {
    n: cases.length,
    answered: ok.length,
    correct: rows.filter((r) => r.correct).length,
    accuracy: pct(rows.filter((r) => r.correct).length, cases.length),
    byKind: group("kind"),
    byDifficulty: group("difficulty"),
    byDomain: group("domain"),
    scoreWithin1: pct(scoreRows.filter((r) => r.within1).length, scoreRows.length),
    scoreMae: scoreRows.length ? Math.round((1000 * scoreRows.reduce((s, r) => s + r.absError, 0)) / scoreRows.length) / 1000 : null,
    ece: ok.length ? Math.round(1000 * ece(rows)) / 1000 : null,
    brier: ok.length ? Math.round((1000 * ok.reduce((s, r) => s + r.brier, 0)) / ok.length) / 1000 : null,
  };
}

async function run() {
  const name = arg("name");
  const url = arg("url");
  if (!name || !url) throw new Error("--name and --url are required (or --board)");
  const model = arg("model");
  const headers = { "Content-Type": "application/json" };
  const tokenEnv = arg("token-env");
  if (tokenEnv) {
    if (!process.env[tokenEnv]) throw new Error(`${tokenEnv} is not set`);
    headers.Authorization = `Bearer ${process.env[tokenEnv]}`;
  }
  const extra = arg("header");
  if (extra) {
    const at = extra.indexOf(":");
    headers[extra.slice(0, at).trim()] = extra.slice(at + 1).trim();
  }
  const { cases, sha256 } = loadCases();
  const rows = [];
  const latencies = [];
  for (const c of cases) {
    const body = model ? { model, ...c.request } : c.request;
    const t0 = performance.now();
    let row;
    let served;
    try {
      const res = await fetch(url, { method: "POST", headers, body: JSON.stringify(body), signal: AbortSignal.timeout(120_000) });
      const data = await res.json().catch(() => ({}));
      latencies.push(performance.now() - t0);
      served = data.model;
      row = res.ok ? scoreCase(c, data.answers?.answer) : { ok: false, error: `HTTP ${res.status}` };
    } catch (err) {
      row = { ok: false, error: String(err?.message ?? err) };
    }
    rows.push({ id: c.id, served, ...row });
    process.stdout.write(row.ok ? (row.correct ? "." : "x") : "E");
  }
  process.stdout.write("\n");
  const summary = summarize(cases, rows);
  const result = {
    name,
    model: model ?? null,
    servedAs: [...new Set(rows.map((r) => r.served).filter(Boolean))],
    note: arg("note", ""),
    date: new Date().toISOString().slice(0, 10),
    cases: { file: "bench/unseen/cases.jsonl", sha256 },
    latencyMs: { median: Math.round(quantile(latencies, 0.5)), p90: Math.round(quantile(latencies, 0.9)) },
    ...summary,
    predictions: rows,
  };
  mkdirSync(RESULTS, { recursive: true });
  const out = join(RESULTS, `${name}.json`);
  writeFileSync(out, `${JSON.stringify(result, null, 2)}\n`);
  console.log(`${name}: ${summary.correct}/${summary.n} = ${summary.accuracy}%  ECE ${summary.ece}  Brier ${summary.brier}  -> ${out}`);
}

function board() {
  const { sha256 } = loadCases();
  const results = readdirSync(RESULTS)
    .filter((f) => f.endsWith(".json"))
    .map((f) => JSON.parse(readFileSync(join(RESULTS, f), "utf8")))
    .filter((r) => r.cases?.sha256 === sha256)
    .sort((a, b) => b.accuracy - a.accuracy || a.ece - b.ece);
  const lines = [
    "| # | Entry | Accuracy | choice | yes/no | score | hard | ECE ↓ | Brier ↓ | Median ms | Date |",
    "|---|---|---|---|---|---|---|---|---|---|---|",
    ...results.map(
      (r, i) =>
        `| ${i + 1} | ${r.name} | **${r.accuracy}** (${r.correct}/${r.n}) | ${r.byKind.choice?.accuracy} | ${r.byKind.noul?.accuracy} | ` +
        `${r.byKind.score?.accuracy} | ${r.byDifficulty.hard?.accuracy} | ${r.ece} | ${r.brier} | ${r.latencyMs.median} | ${r.date} |`,
    ),
  ];
  console.log(lines.join("\n"));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  (process.argv.includes("--board") ? Promise.resolve(board()) : run()).catch((err) => {
    console.error(err.message ?? err);
    process.exit(1);
  });
}
