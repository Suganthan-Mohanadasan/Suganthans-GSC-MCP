import { google } from "googleapis";
import { searchconsole_v1 } from "googleapis";
import * as fs from "fs";
import { AsyncLocalStorage } from "node:async_hooks";
import { authenticateWithOAuth, getScopeTier, scopesForTier } from "./oauth.js";

let cachedClient: searchconsole_v1.Searchconsole | null = null;

export type AuthMode = "service_account" | "oauth";

export function getAuthMode(): AuthMode {
  const mode = process.env.GSC_AUTH_MODE?.toLowerCase();
  if (mode === "oauth") return "oauth";
  return "service_account";
}

// Per-call property override. index.ts sets it from a tool's `site_url`
// argument for the duration of that call; getConfig() then returns it as
// siteUrl, so nested calls (fetchAllRows, inspectUrl, generate_report) use
// the chosen property without every tool function threading it through.
const siteUrlContext = new AsyncLocalStorage<string>();

export function withSiteUrl<T>(siteUrl: string | undefined, fn: () => T): T {
  const trimmed = siteUrl?.trim();
  return trimmed ? siteUrlContext.run(trimmed, fn) : fn();
}

/** The property this call runs against, without throwing (for _meta). */
export function currentSiteUrl(): string | undefined {
  return (
    siteUrlContext.getStore() ||
    process.env.GSC_SITE_URL ||
    process.env.GSC_SITE_URLS?.split(",").map((s) => s.trim()).find(Boolean)
  );
}

export function getConfig() {
  const mode = getAuthMode();
  const siteUrl = siteUrlContext.getStore() || process.env.GSC_SITE_URL;
  const siteUrls = process.env.GSC_SITE_URLS
    ? process.env.GSC_SITE_URLS.split(",").map((s) => s.trim()).filter(Boolean)
    : siteUrl
      ? [siteUrl]
      : [];

  if (mode === "service_account") {
    const keyFile = process.env.GSC_KEY_FILE;
    if (!keyFile) {
      throw new Error(
        "GSC_KEY_FILE environment variable is required in service_account mode. " +
        "Set it to the path of your service account JSON key file, " +
        "or switch to OAuth by setting GSC_AUTH_MODE=oauth."
      );
    }
    if (!siteUrl && siteUrls.length === 0) {
      throw new Error(
        "GSC_SITE_URL environment variable is required. " +
        "Set it to your GSC property URL (e.g. https://yoursite.com/ or sc-domain:yoursite.com)."
      );
    }
    if (!fs.existsSync(keyFile)) {
      throw new Error(`Service account key file not found at: ${keyFile}`);
    }
    return { keyFile, siteUrl: siteUrl || siteUrls[0], siteUrls };
  }

  // OAuth mode
  if (!siteUrl && siteUrls.length === 0) {
    throw new Error(
      "GSC_SITE_URL environment variable is required. " +
      "Set it to your GSC property URL (e.g. https://yoursite.com/ or sc-domain:yoursite.com)."
    );
  }
  return { keyFile: undefined, siteUrl: siteUrl || siteUrls[0], siteUrls };
}

/**
 * The service account key file. Kept apart from getConfig() because building
 * the client needs credentials only: list_properties has to work before a
 * default property is chosen, since it is how you find one.
 */
function serviceAccountKeyFile(): string {
  const keyFile = process.env.GSC_KEY_FILE;
  if (!keyFile) {
    throw new Error(
      "GSC_KEY_FILE environment variable is required in service_account mode. " +
      "Set it to the path of your service account JSON key file, " +
      "or switch to OAuth by setting GSC_AUTH_MODE=oauth."
    );
  }
  if (!fs.existsSync(keyFile)) {
    throw new Error(`Service account key file not found at: ${keyFile}`);
  }
  return keyFile;
}

async function getServiceAccountClient(): Promise<searchconsole_v1.Searchconsole> {
  const keyFile = serviceAccountKeyFile();

  // Same scope set as the OAuth flow, including auth/indexing on the full
  // tier so submit_url / submit_batch work in service-account mode too (#2).
  const auth = new google.auth.GoogleAuth({
    keyFile,
    scopes: scopesForTier(getScopeTier()),
  });

  // The client carries its own credentials. Setting them globally with
  // google.options() let the Indexing API client replace them, after which
  // every Search Console call failed with 403 until a restart (#15).
  return google.searchconsole({ version: "v1", auth });
}

async function getOAuthClient(): Promise<searchconsole_v1.Searchconsole> {
  const oauth2Client = await authenticateWithOAuth();
  return google.searchconsole({ version: "v1", auth: oauth2Client });
}

export async function getSearchConsoleClient(): Promise<searchconsole_v1.Searchconsole> {
  if (cachedClient) return cachedClient;

  const mode = getAuthMode();

  if (mode === "oauth") {
    cachedClient = await getOAuthClient();
  } else {
    cachedClient = await getServiceAccountClient();
  }

  return cachedClient;
}
