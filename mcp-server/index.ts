import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseEnv } from "node:util";
import { serveStdio } from "@modelcontextprotocol/server/stdio";
import { Bridge } from "./bridge";
import { buildServer } from "./tools";

function readToken() {
  if (process.env.RENEWALGUARD_BRIDGE_TOKEN !== undefined) return process.env.RENEWALGUARD_BRIDGE_TOKEN;
  try {
    const path = resolve(__dirname, "../../../.env.development.local");
    return parseEnv(readFileSync(path, "utf8")).RENEWALGUARD_BRIDGE_TOKEN;
  } catch {
    return undefined;
  }
}

serveStdio(() => buildServer(new Bridge(readToken())));
