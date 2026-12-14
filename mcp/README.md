# keel-decider-mcp

MCP server for [Keel](https://github.com/sivamatic/Keel), a local decision model for agents. It gives any MCP client
three tools:

- `keel_status`: is Keel on, and which model answers.
- `keel_decide`: ask typed questions (choice, score or yes/no) about a piece of text and get calibrated probabilities.
- `keel_switch`: turn Keel on or off when the user asks.

The server is a thin bridge. Decisions are made by a Keel server you run yourself; nothing leaves your machine.

## Use it

1. Run Keel, either from a clone (`npm install && npm run dev`) or in Docker:

   ```bash
   docker run -d --name keel -p 127.0.0.1:8080:8080 -e KEEL_SECRET="$(openssl rand -base64 48)" ghcr.io/sivamatic/keel:3.1
   ```

2. Add the server to your MCP client:

   ```json
   { "command": "npx", "args": ["-y", "keel-decider-mcp"], "env": { "KEEL_TOKEN": "<your key>" } }
   ```

   Get the key with `npm run -s keel:token` in the clone, or `docker exec keel npm run -s keel:token`. With a clone on
   the same machine you can leave `KEEL_TOKEN` out: the server reads the local key from `~/.keel/secret` itself.

Client-specific setup (Copilot CLI, VS Code, Claude Code, Codex, Cursor) is in
[Integrations](https://github.com/sivamatic/Keel/blob/main/docs/integrations.md).

## Settings

| Variable | Default | Meaning |
|---|---|---|
| `KEEL_URL` | `http://localhost:8080` | Where Keel runs |
| `KEEL_TOKEN` | derived locally | The key. If unset and `KEEL_URL` is loopback, read from `KEEL_SECRET` or `~/.keel/secret`. |
| `KEEL_TIMEOUT_MS` | `15000` | Per-request timeout |

Apache-2.0.
