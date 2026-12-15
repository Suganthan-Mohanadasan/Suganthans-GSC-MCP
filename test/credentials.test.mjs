// The two Google clients keep their own credentials (#15).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

test("building the Indexing API client leaves the Search Console client's credentials alone (#15)", async () => {
  const require = createRequire(import.meta.url);
  const { google } = require("googleapis");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gsc-mcp-test-"));
  const keyFile = path.join(dir, "key.json");
  // Shaped like a service account key. Nothing here is ever sent to Google.
  fs.writeFileSync(keyFile, JSON.stringify({ type: "service_account", client_email: "test@example.iam.gserviceaccount.com", private_key: "not a key" }));
  const saved = { ...process.env };
  process.env.GSC_KEY_FILE = keyFile;
  process.env.GSC_SITE_URL = "sc-domain:example.com";
  delete process.env.GSC_AUTH_MODE;
  delete process.env.GSC_SCOPES;

  const realOptions = google.options.bind(google);
  let globalAuthSets = 0;
  google.options = (opts) => {
    if (opts && "auth" in opts) globalAuthSets++;
    return realOptions(opts);
  };
  try {
    const { getSearchConsoleClient } = require("../dist/auth.js");
    const { getIndexingClient } = require("../dist/tools/submit-url.js");
    const searchConsole = await getSearchConsoleClient();
    const indexing = await getIndexingClient();
    assert.equal(globalAuthSets, 0, "neither client may set credentials for the whole process");
    const scopesOf = (client) => client.context._options.auth.scopes;
    assert.deepEqual(scopesOf(indexing), ["https://www.googleapis.com/auth/indexing"]);
    assert.ok(scopesOf(searchConsole).includes("https://www.googleapis.com/auth/webmasters.readonly"));
    assert.notEqual(searchConsole.context._options.auth, indexing.context._options.auth);
  } finally {
    google.options = realOptions;
    process.env = saved;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("the Search Console client can be built with a key file and no default property", async () => {
  const require = createRequire(import.meta.url);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gsc-mcp-test-"));
  const keyFile = path.join(dir, "key.json");
  fs.writeFileSync(keyFile, JSON.stringify({ type: "service_account", client_email: "test@example.iam.gserviceaccount.com", private_key: "not a key" }));
  const saved = { ...process.env };
  process.env.GSC_KEY_FILE = keyFile;
  delete process.env.GSC_SITE_URL;
  delete process.env.GSC_SITE_URLS;
  delete process.env.GSC_AUTH_MODE;
  try {
    // A fresh copy of the module, so the client cached by the test above is not handed back.
    const authPath = require.resolve("../dist/auth.js");
    delete require.cache[authPath];
    const auth = require("../dist/auth.js");
    // list_properties is how a default property is found, so it cannot need one.
    const client = await auth.getSearchConsoleClient();
    assert.equal(typeof client.sites.list, "function");
    // A tool that does query a property still says what is missing.
    assert.throws(() => auth.getConfig(), /GSC_SITE_URL environment variable is required/);
    process.env.GSC_KEY_FILE = path.join(dir, "missing.json");
    delete require.cache[authPath];
    await assert.rejects(() => require("../dist/auth.js").getSearchConsoleClient(), /Service account key file not found/);
  } finally {
    process.env = saved;
    delete require.cache[require.resolve("../dist/auth.js")];
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
