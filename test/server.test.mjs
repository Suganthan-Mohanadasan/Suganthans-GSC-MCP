// The built server over stdio, the way Claude talks to it. Listing tools needs no Google credentials.
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const entry = fileURLToPath(new URL("../dist/index.js", import.meta.url));
const readRoot = (name) => readFileSync(fileURLToPath(new URL(`../${name}`, import.meta.url)), "utf8");
const pkg = JSON.parse(readRoot("package.json"));
const NO_SITE_URL = ["multi_site_dashboard", "submit_url", "submit_batch", "image_page_audit", "list_properties"];
const NEW_IN_2_6 = ["branded_vs_non_branded", "multimodal_search_overview", "genai_overview", "genai_pages", "click_loss_breakdown", "genai_changes", "list_properties"];

test("the server lists 36 tools, with site_url on every tool that queries a property", async () => {
  const transport = new StdioClientTransport({ command: process.execPath, args: [entry], stderr: "ignore" });
  const client = new Client({ name: "gsc-mcp-test", version: "1.0.0" });
  await client.connect(transport);
  try {
    assert.equal(client.getServerVersion().version, pkg.version);
    const { tools } = await client.listTools();
    assert.equal(tools.length, 36);
    assert.equal(new Set(tools.map((t) => t.name)).size, 36);
    for (const name of NEW_IN_2_6) assert.ok(tools.some((t) => t.name === name), name);

    for (const tool of tools) {
      const has = "site_url" in (tool.inputSchema.properties || {});
      assert.equal(has, !NO_SITE_URL.includes(tool.name), tool.name);
      assert.ok(tool.description.length > 40, tool.name);
    }

    const props = (name) => tools.find((t) => t.name === name).inputSchema.properties;
    assert.deepEqual(props("advanced_search_analytics").scope.enum, ["overall", "generativeAi"]);
    assert.deepEqual(props("advanced_search_analytics").search_type.enum, ["web", "image", "video", "news", "discover", "googleNews", "webMultimodal"]);
    assert.deepEqual(Object.keys(props("click_loss_breakdown")), ["days", "start_date", "end_date", "compare_start_date", "compare_end_date", "page", "top_pages", "include_gains", "site_url"]);
    assert.deepEqual(Object.keys(props("genai_overview")), ["days", "granularity", "country_limit", "site_url"]);
    assert.deepEqual(Object.keys(props("genai_pages")), ["days", "min_impressions", "row_limit", "sort_by", "hidden_query_check", "site_url"]);
    assert.deepEqual(Object.keys(props("genai_changes")), ["days", "min_impressions", "row_limit", "site_url"]);
    assert.deepEqual(Object.keys(props("list_properties")), []);

    // The README states the tool count in three places, and all three must match the server.
    const readme = readRoot("README.md");
    assert.equal(readme.match(/img\.shields\.io\/badge\/tools-(\d+)-/)[1], String(tools.length));
    assert.equal(readme.match(/^## All (\d+) tools$/m)[1], String(tools.length));
    assert.equal(readme.match(/^(\d+) tools\. /m)[1], String(tools.length));
    for (const tool of tools) assert.ok(readme.includes("`" + tool.name + "`"), `${tool.name} is missing from the README`);
  } finally {
    await client.close();
  }
});

test("every place that states the version agrees with package.json", () => {
  assert.match(pkg.version, /^\d+\.\d+\.\d+$/);
  assert.equal(JSON.parse(readRoot("manifest.json")).version, pkg.version);
  const lock = JSON.parse(readRoot("package-lock.json"));
  assert.equal(lock.version, pkg.version);
  assert.equal(lock.packages[""].version, pkg.version);
  assert.equal(execFileSync(process.execPath, [entry, "--version"], { encoding: "utf8" }).trim(), pkg.version);
  assert.ok(readRoot("README.md").includes(`**v${pkg.version}**`), "the README changelog has an entry for this version");
});
