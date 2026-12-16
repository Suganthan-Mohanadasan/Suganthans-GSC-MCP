/**
 * The Indexing API client, with its own credentials. It must not touch
 * google.options(): the Search Console client shares that global, and an
 * indexing only credential there broke every later Search Console call (#15).
 */
export declare function getIndexingClient(): Promise<import("googleapis").indexing_v3.Indexing>;
interface SubmitResult {
    url: string;
    type: string;
    notifyTime: string | null;
    success: boolean;
    error: string | null;
    note: string;
}
export declare function submitUrl(url: string, action?: "URL_UPDATED" | "URL_DELETED"): Promise<SubmitResult>;
export declare function submitBatch(urls: string[], action?: "URL_UPDATED" | "URL_DELETED"): Promise<{
    results: SubmitResult[];
    summary: {
        total: number;
        succeeded: number;
        failed: number;
        note: string;
    };
}>;
export {};
