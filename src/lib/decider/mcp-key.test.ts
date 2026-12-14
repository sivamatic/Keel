import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { test } from "node:test";
import { localKey } from "../../../mcp/local-key.mjs";
import { copilotKey } from "./auth.server.ts";

test("MCP local key matches the server key for KEEL_SECRET", () => {
  const saved = process.env.KEEL_SECRET;
  process.env.KEEL_SECRET = "parity-test-secret";
  try {
    assert.equal(localKey({ KEEL_SECRET: "parity-test-secret" }), copilotKey());
  } finally {
    if (saved === undefined) delete process.env.KEEL_SECRET;
    else process.env.KEEL_SECRET = saved;
  }
});

test("MCP local key reads the secret file and never creates one", () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "keel-key-"));
  const file = path.join(dir, "secret");
  assert.equal(localKey({ KEEL_SECRET_FILE: file }), "");
  writeFileSync(file, "file-secret\n");
  assert.equal(localKey({ KEEL_SECRET_FILE: file }), localKey({ KEEL_SECRET: "file-secret" }));
  assert.equal(localKey({ KEEL_SECRET_FILE: file }).length, 40);
});
