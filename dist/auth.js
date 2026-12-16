"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.getAuthMode = getAuthMode;
exports.withSiteUrl = withSiteUrl;
exports.currentSiteUrl = currentSiteUrl;
exports.getConfig = getConfig;
exports.getSearchConsoleClient = getSearchConsoleClient;
const googleapis_1 = require("googleapis");
const fs = __importStar(require("fs"));
const node_async_hooks_1 = require("node:async_hooks");
const oauth_js_1 = require("./oauth.js");
let cachedClient = null;
function getAuthMode() {
    const mode = process.env.GSC_AUTH_MODE?.toLowerCase();
    if (mode === "oauth")
        return "oauth";
    return "service_account";
}
// Per-call property override. index.ts sets it from a tool's `site_url`
// argument for the duration of that call; getConfig() then returns it as
// siteUrl, so nested calls (fetchAllRows, inspectUrl, generate_report) use
// the chosen property without every tool function threading it through.
const siteUrlContext = new node_async_hooks_1.AsyncLocalStorage();
function withSiteUrl(siteUrl, fn) {
    const trimmed = siteUrl?.trim();
    return trimmed ? siteUrlContext.run(trimmed, fn) : fn();
}
/** The property this call runs against, without throwing (for _meta). */
function currentSiteUrl() {
    return (siteUrlContext.getStore() ||
        process.env.GSC_SITE_URL ||
        process.env.GSC_SITE_URLS?.split(",").map((s) => s.trim()).find(Boolean));
}
function getConfig() {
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
            throw new Error("GSC_KEY_FILE environment variable is required in service_account mode. " +
                "Set it to the path of your service account JSON key file, " +
                "or switch to OAuth by setting GSC_AUTH_MODE=oauth.");
        }
        if (!siteUrl && siteUrls.length === 0) {
            throw new Error("GSC_SITE_URL environment variable is required. " +
                "Set it to your GSC property URL (e.g. https://yoursite.com/ or sc-domain:yoursite.com).");
        }
        if (!fs.existsSync(keyFile)) {
            throw new Error(`Service account key file not found at: ${keyFile}`);
        }
        return { keyFile, siteUrl: siteUrl || siteUrls[0], siteUrls };
    }
    // OAuth mode
    if (!siteUrl && siteUrls.length === 0) {
        throw new Error("GSC_SITE_URL environment variable is required. " +
            "Set it to your GSC property URL (e.g. https://yoursite.com/ or sc-domain:yoursite.com).");
    }
    return { keyFile: undefined, siteUrl: siteUrl || siteUrls[0], siteUrls };
}
/**
 * The service account key file. Kept apart from getConfig() because building
 * the client needs credentials only: list_properties has to work before a
 * default property is chosen, since it is how you find one.
 */
function serviceAccountKeyFile() {
    const keyFile = process.env.GSC_KEY_FILE;
    if (!keyFile) {
        throw new Error("GSC_KEY_FILE environment variable is required in service_account mode. " +
            "Set it to the path of your service account JSON key file, " +
            "or switch to OAuth by setting GSC_AUTH_MODE=oauth.");
    }
    if (!fs.existsSync(keyFile)) {
        throw new Error(`Service account key file not found at: ${keyFile}`);
    }
    return keyFile;
}
async function getServiceAccountClient() {
    const keyFile = serviceAccountKeyFile();
    // Same scope set as the OAuth flow, including auth/indexing on the full
    // tier so submit_url / submit_batch work in service-account mode too (#2).
    const auth = new googleapis_1.google.auth.GoogleAuth({
        keyFile,
        scopes: (0, oauth_js_1.scopesForTier)((0, oauth_js_1.getScopeTier)()),
    });
    // The client carries its own credentials. Setting them globally with
    // google.options() let the Indexing API client replace them, after which
    // every Search Console call failed with 403 until a restart (#15).
    return googleapis_1.google.searchconsole({ version: "v1", auth });
}
async function getOAuthClient() {
    const oauth2Client = await (0, oauth_js_1.authenticateWithOAuth)();
    return googleapis_1.google.searchconsole({ version: "v1", auth: oauth2Client });
}
async function getSearchConsoleClient() {
    if (cachedClient)
        return cachedClient;
    const mode = getAuthMode();
    if (mode === "oauth") {
        cachedClient = await getOAuthClient();
    }
    else {
        cachedClient = await getServiceAccountClient();
    }
    return cachedClient;
}
