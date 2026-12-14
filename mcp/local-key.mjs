// Derives the local Keel key the same way src/lib/decider/auth.server.ts does, without TypeScript, so the MCP
// server works from npm and inside the image. Read-only: it never creates a secret. If none exists yet, start Keel
// once (it writes ~/.keel/secret) or set KEEL_TOKEN.
import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

const PURPOSE = "keel-local-decider-v1";

export function localKey(env = process.env) {
  let secret = env.KEEL_SECRET?.trim();
  if (!secret) {
    const file = env.KEEL_SECRET_FILE?.trim() || path.join(os.homedir(), ".keel", "secret");
    try {
      secret = readFileSync(file, "utf8").trim();
    } catch {
      return "";
    }
  }
  if (!secret) return "";
  return createHmac("sha256", secret).update(PURPOSE).digest("base64url").slice(0, 40);
}
