/**
 * Upstream backend: forwards a decider-upstream request to another System One server (for example
 * karpo-decision's `karpo_decision.serve.server`, or a second Keel) and reads its answers back as Keel weights.
 * Server-only.
 */
import { isLoopbackUrl } from "./pro.server.ts";
import type { DecisionRequest, Json, WeightBag } from "./wire";

const TIMEOUT_MS = 60_000;

export type UpstreamConfig = {
  url: string;
  /** Sent as `Authorization: Bearer <token>` when set. Never logged. */
  token?: string;
  /** Sent as the request's `model` when set; some servers (Jev, MSD1) need one, karpo-decision ignores it. */
  model?: string;
};

/**
 * The configured upstream, or null. Decision state stays on the machine unless KEEL_UPSTREAM_ALLOW_REMOTE=1 is set
 * explicitly, because a remote upstream receives every state and question Keel is asked.
 */
export function upstreamConfig(env: Record<string, string | undefined> = process.env): UpstreamConfig | null {
  const raw = env.KEEL_UPSTREAM_URL?.trim();
  if (!raw) return null;
  const url = raw.replace(/\/+$/, "");
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
  } catch {
    return null;
  }
  if (!isLoopbackUrl(url) && env.KEEL_UPSTREAM_ALLOW_REMOTE !== "1") return null;
  const token = env.KEEL_UPSTREAM_TOKEN?.trim() || undefined;
  const model = env.KEEL_UPSTREAM_MODEL?.trim() || undefined;
  return { url, token, model };
}

/** The System One body an upstream receives: Keel's normalized questions, in the plainest wire shape. */
export function upstreamBody(request: DecisionRequest, model?: string): Record<string, Json> {
  const questions: Record<string, Json> = {};
  for (const q of request.questions) {
    if (q.type === "choice") {
      questions[q.id] = {
        type: "choice",
        instructions: q.instructions,
        criteria: Object.fromEntries(q.options.map((o) => [o.key, o.description])),
      };
    } else if (q.type === "score") {
      questions[q.id] = { type: "score", instructions: q.instructions, criteria: q.legend ?? q.levels };
    } else {
      const question: Record<string, Json> = { type: "noul", instructions: q.instructions };
      if (q.yes || q.no) question.criteria = { true: q.yes, false: q.no };
      questions[q.id] = question;
    }
  }
  const body: Record<string, Json> = { state: request.state, questions };
  if (model) body.model = model;
  return body;
}

function num(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;
}

/** Upstream answers as Keel weights, or null when any question is missing or malformed. */
export function weightsFromAnswers(request: DecisionRequest, answers: unknown): WeightBag | null {
  if (!answers || typeof answers !== "object" || Array.isArray(answers)) return null;
  const bag: WeightBag = {};
  for (const q of request.questions) {
    const a = (answers as Record<string, unknown>)[q.id] as Record<string, unknown> | undefined;
    if (!a || typeof a !== "object") return null;
    if (q.type === "noul") {
      const p = num(a.noul);
      if (p === null || p > 1) return null;
      bag[q.id] = { yes: p * 100 };
      continue;
    }
    const probs = a.probabilities as Record<string, unknown> | undefined;
    const keys = q.type === "choice" ? q.options.map((o) => o.key) : q.levels.map((_, i) => String(i));
    const weights: Record<string, number> = {};
    if (probs && typeof probs === "object") {
      for (const key of keys) {
        const p = num(probs[key]);
        if (p === null) return null;
        weights[key] = p;
      }
    } else if (q.type === "choice" && typeof a.choice === "string" && keys.includes(a.choice)) {
      for (const key of keys) weights[key] = key === a.choice ? 1 : 0;
    } else {
      return null;
    }
    if (Object.values(weights).every((w) => w === 0)) return null;
    bag[q.id] = weights;
  }
  return bag;
}

export type UpstreamResult = { weights: WeightBag; model: string };

/** Weights from the upstream, or null when it is not configured, not reachable, or answers badly. */
export async function upstreamWeights(
  request: DecisionRequest,
  fetchImpl: typeof fetch = fetch,
  env: Record<string, string | undefined> = process.env,
): Promise<UpstreamResult | null> {
  const config = upstreamConfig(env);
  if (!config) return null;
  try {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    if (config.token) headers.Authorization = `Bearer ${config.token}`;
    const res = await fetchImpl(`${config.url}/v1/systemone`, {
      method: "POST",
      headers,
      body: JSON.stringify(upstreamBody(request, config.model)),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) return null;
    const body = (await res.json()) as { model?: unknown; answers?: unknown };
    const weights = weightsFromAnswers(request, body.answers);
    if (!weights) return null;
    const name = typeof body.model === "string" && body.model.trim() ? body.model.trim().slice(0, 128) : "unknown";
    return { weights, model: `upstream:${name}` };
  } catch {
    return null;
  }
}
