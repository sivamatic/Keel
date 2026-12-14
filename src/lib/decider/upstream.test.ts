import assert from "node:assert/strict";
import test from "node:test";
import { upstreamBody, upstreamConfig, upstreamWeights, weightsFromAnswers } from "./upstream.server.ts";
import { projectWeights, tryParse, type DecisionRequest } from "./wire.ts";

function request(): DecisionRequest {
  const parsed = tryParse({
    model: "decider-upstream",
    state: "",
    questions: {
      act: { type: "choice", instructions: "Next step?", options: ["Edit the file", "Ask the user"] },
      risk: { type: "score", instructions: "How risky?", criteria: { "0": "low", "1": "medium", "2": "high" } },
      risky: { type: "noul", instructions: "Is it risky?" },
    },
  });
  assert.ok(parsed.ok);
  return parsed.request;
}

const ENV = { KEEL_UPSTREAM_URL: "http://127.0.0.1:18440/" };

function fakeFetch(status: number, body: unknown, seen: { url: string; init: RequestInit }[] = []): typeof fetch {
  return (async (url: string, init: RequestInit) => {
    seen.push({ url, init });
    return new Response(JSON.stringify(body), { status });
  }) as unknown as typeof fetch;
}

test("upstream config is loopback-only unless remote is allowed explicitly", () => {
  assert.equal(upstreamConfig({}), null);
  assert.deepEqual(upstreamConfig(ENV), { url: "http://127.0.0.1:18440", token: undefined, model: undefined });
  assert.equal(upstreamConfig({ KEEL_UPSTREAM_URL: "https://decide.example.com" }), null);
  assert.equal(upstreamConfig({ KEEL_UPSTREAM_URL: "file:///etc/passwd", KEEL_UPSTREAM_ALLOW_REMOTE: "1" }), null);
  assert.deepEqual(
    upstreamConfig({ KEEL_UPSTREAM_URL: "https://decide.example.com", KEEL_UPSTREAM_ALLOW_REMOTE: "1", KEEL_UPSTREAM_TOKEN: "t" }),
    { url: "https://decide.example.com", token: "t", model: undefined },
  );
});

test("the upstream gets criteria objects and lists, never Keel's options array", () => {
  const body = upstreamBody(request()) as { state: unknown; questions: Record<string, Record<string, unknown>> };
  assert.equal(body.state, "");
  assert.deepEqual(body.questions.act!.criteria, { edit_the_file: "Edit the file", ask_the_user: "Ask the user" });
  assert.deepEqual(body.questions.risk!.criteria, ["low", "medium", "high"]);
  assert.equal("criteria" in body.questions.risky!, false);
  assert.equal("model" in body, false);
});

test("upstream answers become Keel answers with the upstream's model name", async () => {
  const seen: { url: string; init: RequestInit }[] = [];
  const answers = {
    act: { type: "choice", choice: "ask_the_user", probabilities: { edit_the_file: 0.2, ask_the_user: 0.8 } },
    risk: { type: "score", score: 1.6, probabilities: { "0": 0.1, "1": 0.2, "2": 0.7 } },
    risky: { type: "noul", noul: 0.9 },
  };
  const got = await upstreamWeights(request(), fakeFetch(200, { model: "karpo-decision-9B", answers }, seen), ENV);
  assert.ok(got);
  assert.equal(got.model, "upstream:karpo-decision-9B");
  assert.equal(seen[0]!.url, "http://127.0.0.1:18440/v1/systemone");
  const projected = projectWeights(request(), got.weights);
  assert.equal(projected.act!.type === "choice" && projected.act!.choice, "ask_the_user");
  assert.equal(projected.risk!.type === "score" && projected.risk!.score, 1.6);
  assert.equal(projected.risky!.type === "noul" && projected.risky!.noul, 0.9);
});

test("bad or partial upstream answers are rejected rather than guessed", async () => {
  const r = request();
  assert.equal(weightsFromAnswers(r, null), null);
  assert.equal(weightsFromAnswers(r, { act: { choice: "edit_the_file" } }), null);
  assert.equal(
    weightsFromAnswers(r, {
      act: { choice: "edit_the_file" },
      risk: { probabilities: { "0": 1 } },
      risky: { noul: 0.4 },
    }),
    null,
  );
  assert.equal(
    weightsFromAnswers(r, { act: { choice: "edit_the_file" }, risk: { probabilities: { "0": 1, "1": 0, "2": 0 } }, risky: { noul: 1.5 } }),
    null,
  );
  assert.equal(await upstreamWeights(r, fakeFetch(500, {}), ENV), null);
  const down = (async () => {
    throw new TypeError("fetch failed");
  }) as unknown as typeof fetch;
  assert.equal(await upstreamWeights(r, down, ENV), null);
  let called = false;
  const spy = (async () => {
    called = true;
    return new Response("{}");
  }) as unknown as typeof fetch;
  assert.equal(await upstreamWeights(r, spy, {}), null);
  assert.equal(called, false);
});

test("a token is sent as a bearer and a configured model is forwarded", async () => {
  const seen: { url: string; init: RequestInit }[] = [];
  const answers = {
    act: { choice: "edit_the_file" },
    risk: { probabilities: { "0": 1, "1": 0, "2": 0 } },
    risky: { noul: 0.1 },
  };
  const env = { ...ENV, KEEL_UPSTREAM_TOKEN: "secret-value", KEEL_UPSTREAM_MODEL: "jev-latest" };
  assert.ok(await upstreamWeights(request(), fakeFetch(200, { answers }, seen), env));
  const headers = seen[0]!.init.headers as Record<string, string>;
  assert.equal(headers.Authorization, "Bearer secret-value");
  assert.equal(JSON.parse(String(seen[0]!.init.body)).model, "jev-latest");
});
