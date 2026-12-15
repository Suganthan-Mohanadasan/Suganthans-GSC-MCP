"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.VERSION = void 0;
const node_fs_1 = require("node:fs");
const node_path_1 = require("node:path");
/**
 * The package version, read from package.json at start up, so the server
 * handshake, `--version`, the start up line and the report footer all say
 * the same thing and none of them needs bumping by hand.
 */
function readVersion() {
    try {
        const pkg = JSON.parse((0, node_fs_1.readFileSync)((0, node_path_1.join)(__dirname, "..", "package.json"), "utf8"));
        return typeof pkg.version === "string" && pkg.version ? pkg.version : "unknown";
    }
    catch {
        return "unknown";
    }
}
exports.VERSION = readVersion();
