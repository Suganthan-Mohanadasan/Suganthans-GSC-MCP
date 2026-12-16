import { google } from "googleapis";
import { getAuthMode } from "../auth.js";
import { authenticateWithOAuth, getScopeTier } from "../oauth.js";
import * as fs from "fs";

/**
 * The Indexing API client, with its own credentials. It must not touch
 * google.options(): the Search Console client shares that global, and an
 * indexing only credential there broke every later Search Console call (#15).
 */
export async function getIndexingClient() {
  const mode = getAuthMode();

  if (mode === "oauth" && getScopeTier() === "readonly") {
    throw new Error(
      "URL submission needs full access, but this install is in read only mode (GSC_SCOPES=readonly). " +
      "Re-run `npx suganthan-gsc-mcp setup --reauth` and choose full access, then try again."
    );
  }

  if (mode === "oauth") {
    const oauth2Client = await authenticateWithOAuth();
    return google.indexing({ version: "v3", auth: oauth2Client });
  }

  const keyFile = process.env.GSC_KEY_FILE;
  if (!keyFile || !fs.existsSync(keyFile)) {
    throw new Error("GSC_KEY_FILE is required for indexing API in service_account mode.");
  }
  const auth = new google.auth.GoogleAuth({
    keyFile,
    scopes: ["https://www.googleapis.com/auth/indexing"],
  });
  return google.indexing({ version: "v3", auth });
}

interface SubmitResult {
  url: string;
  type: string;
  notifyTime: string | null;
  success: boolean;
  error: string | null;
  note: string;
}

export async function submitUrl(
  url: string,
  action: "URL_UPDATED" | "URL_DELETED" = "URL_UPDATED"
): Promise<SubmitResult> {
  try {
    const indexing = await getIndexingClient();

    const response = await indexing.urlNotifications.publish({
      requestBody: {
        url,
        type: action,
      },
    });

    return {
      url,
      type: action,
      notifyTime: response.data.urlNotificationMetadata?.latestUpdate?.notifyTime || null,
      success: true,
      error: null,
      note:
        "Google has been notified. The Indexing API officially supports JobPosting and BroadcastEvent schema types, but processes requests for all page types. Priority is not guaranteed for non-job pages.",
    };
  } catch (err: any) {
    return {
      url,
      type: action,
      notifyTime: null,
      success: false,
      error: err.message || String(err),
      note:
        "Submission failed. Ensure the Indexing API is enabled in your Google Cloud project and the service account has owner access in Search Console.",
    };
  }
}

export async function submitBatch(
  urls: string[],
  action: "URL_UPDATED" | "URL_DELETED" = "URL_UPDATED"
): Promise<{ results: SubmitResult[]; summary: { total: number; succeeded: number; failed: number; note: string } }> {
  if (urls.length > 200) {
    throw new Error(
      `Google's Indexing API has a daily quota of 200 requests. You provided ${urls.length} URLs. Please reduce to 200 or fewer.`
    );
  }

  const results: SubmitResult[] = [];

  for (const url of urls) {
    const result = await submitUrl(url, action);
    results.push(result);

    // Small delay to avoid rate limiting
    if (urls.length > 10) {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }

  const succeeded = results.filter((r) => r.success).length;
  const failed = results.filter((r) => !r.success).length;

  return {
    results,
    summary: {
      total: urls.length,
      succeeded,
      failed,
      note: `Daily quota is 200 URL notifications. ${succeeded} submitted successfully, ${failed} failed.`,
    },
  };
}
