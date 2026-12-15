import { fetchAllRows, fetchGenAiRows } from "../analytics.js";
interface CtrOpportunity {
    page: string;
    clicks: number;
    impressions: number;
    ctr: number;
    position: number;
    expectedCtr: number;
    ctrGap: number;
    potentialExtraClicks: number;
    aiShareOfImpressions?: number;
    impressionsOutsideAi?: number;
    ctrOutsideAi?: number;
    potentialExtraClicksOutsideAi?: number;
}
export interface CtrOpportunitiesDeps {
    fetchAllRows: typeof fetchAllRows;
    fetchGenAiRows: typeof fetchGenAiRows;
}
export declare function ctrOpportunities(days?: number, minImpressions?: number, deps?: CtrOpportunitiesDeps): Promise<CtrOpportunity[]>;
export {};
