# Upstream backend (`decider-upstream`)

Keel can forward decisions to another System One server and still give your agents the same key, switch, MCP tools and
UI. The main use is running an open-weight decision model that is stronger than Keel's own, such as
[karpo-decision](https://github.com/machinepulse-ai/karpo-decision) (Apache-2.0), behind Keel.

A request gets the upstream only when it pins `"model": "decider-upstream"`. Everything else is unchanged:
`decider-latest` stays on Keel-Lite, and `decider-pro-1.0.0` stays on the Keel-Pro sidecar.

## How it works

1. Keel authenticates the request, checks the switch and validates the questions as usual.
2. It sends the normalized request (`state`, and `questions` with plain `criteria`) to `POST <KEEL_UPSTREAM_URL>/v1/systemone`.
3. It reads `answers.<id>.probabilities` (or `noul`) back and applies the same post-processing as every other Keel model.
   The response `model` is `upstream:<name the upstream reported>`, for example `upstream:karpo-decision`.
4. If the upstream is not configured, not reachable, slower than 60 s, or answers in a shape Keel cannot read, the
   request fails with **503**. Keel never falls back to another model silently, because a client that pinned a model
   should not get a different one without knowing.

## Settings

| Variable | Default | What it does |
|---|---|---|
| `KEEL_UPSTREAM_URL` | unset (pin disabled) | Base URL of the upstream server; Keel appends `/v1/systemone` |
| `KEEL_UPSTREAM_ALLOW_REMOTE` | unset | Set to `1` to allow a non-loopback URL. Without it, only `localhost`, `127.x` and `::1` are accepted |
| `KEEL_UPSTREAM_TOKEN` | unset | Sent as `Authorization: Bearer …` to the upstream. Never logged |
| `KEEL_UPSTREAM_MODEL` | unset | Sent as the upstream request's `model`. Some servers need one; karpo-decision ignores it |

A remote upstream receives every `state` and question that Keel is asked. That is why remote URLs are off by default.
Turn them on only for a server you run or trust, and use HTTPS.

## Run karpo-decision behind Keel

You need an NVIDIA GPU (the 9B checkpoint takes about 20 GB in bf16; 2B and 0.8B fit on much smaller cards) and Python
3.12 with a CUDA build of PyTorch.

```bash
python -m venv .venv && . .venv/bin/activate         # Windows: .venv\Scripts\activate
pip install "karpo-decision[qwen] @ git+https://github.com/machinepulse-ai/karpo-decision"
huggingface-cli download MachinePulseAI/karpo-decision-9B --local-dir models/karpo-decision-9B
torchrun --standalone --nproc_per_node 1 -m karpo_decision.serve.server \
  --checkpoint models/karpo-decision-9B --port 18440
```

Then start Keel pointed at it:

```bash
KEEL_UPSTREAM_URL=http://127.0.0.1:18440 npm run dev          # PowerShell: $env:KEEL_UPSTREAM_URL = "http://127.0.0.1:18440"
```

```bash
curl -s http://localhost:8080/api/v1/systemone \
  -H "Authorization: Bearer $KEEL_TOKEN" -H "Content-Type: application/json" \
  -d '{"model":"decider-upstream","state":"Checkout API returns 500 for 40% of EU users since the 14:05 deploy. Rollback is available.",
       "questions":{"route":{"type":"choice","instructions":"Which team owns this?",
                             "criteria":{"payments":"checkout and payment APIs","docs":"documentation","hr":"people ops"}},
                    "rollback":{"type":"noul","instructions":"Should we roll back now?"}}}'
```

This is a real response, from karpo-decision-9B on an RTX 5090:

```json
{
  "model": "upstream:karpo-decision",
  "answers": {
    "route":    { "type": "choice", "choice": "payments", "confidence": 1,
                  "probabilities": { "hr": 0, "docs": 0.0001, "payments": 0.9999 } },
    "rollback": { "type": "noul", "noul": 0.974 }
  },
  "usage": { "input_tokens": 0, "output_tokens": 0 }
}
```

### Windows notes

On native Windows, `torchrun`'s rendezvous can fail (`use_libuv was requested but PyTorch was built without libuv
support`), and the Windows PyTorch wheels are built without flash attention, which karpo-decision's packed path uses.
What worked for us: run the server module directly as a single rank (`RANK=0 LOCAL_RANK=0 WORLD_SIZE=1
MASTER_ADDR=127.0.0.1 MASTER_PORT=29517 USE_LIBUV=0`) and replace `torch.nn.attention.varlen.varlen_attn` with a
per-sequence `scaled_dot_product_attention` loop before importing the server. It is the same math with a slower kernel;
the 9B still answered in a median 55 ms per request through Keel on our [unseen benchmark](unseen-bench.md). Linux and
WSL2 do not need this.

## From an agent

The MCP tool `keel_decide` takes the same `model` field:

```json
{ "model": "decider-upstream", "state": "…", "questions": { … } }
```

Agents keep using `decider-latest` for cheap, high-volume calls and pin `decider-upstream` (or `decider-pro-1.0.0`)
for the decisions that matter. On a 503, retry with `decider-latest` or escalate.

## Other upstreams

Any server that speaks the System One wire works: a second Keel on another machine (`KEEL_UPSTREAM_URL` pointing at its
`/api` prefix), or a hosted service. Hosted services need a key (`KEEL_UPSTREAM_TOKEN`), usually a model name
(`KEEL_UPSTREAM_MODEL`), and `KEEL_UPSTREAM_ALLOW_REMOTE=1`, and they see your decision state, so read their data terms
first.

## Licences

karpo-decision code and weights are Apache-2.0 (MachinePulse Pte. Ltd.; weights on Hugging Face as [MachinePulseAI](https://huggingface.co/MachinePulseAI)). Keel does not ship or download them; you fetch them
yourself. See [Licenses](licenses.md).
