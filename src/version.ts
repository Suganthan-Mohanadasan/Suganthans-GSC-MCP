import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * The package version, read from package.json at start up, so the server
 * handshake, `--version`, the start up line and the report footer all say
 * the same thing and none of them needs bumping by hand.
 */
function readVersion(): string {
  try {
    const pkg = JSON.parse(readFileSync(join(__dirname, "..", "package.json"), "utf8"));
    return typeof pkg.version === "string" && pkg.version ? pkg.version : "unknown";
  } catch {
    return "unknown";
  }
}

export const VERSION = readVersion();
