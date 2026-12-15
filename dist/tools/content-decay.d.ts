import { fetchAllRows, fetchGenAiRows } from "../analytics.js";
interface DecayingPage {
    page: string;
    period1Clicks: number;
    period2Clicks: number;
    period3Clicks: number;
    totalClickLoss: number;
    period1Position: number;
    period2Position: number;
    period3Position: number;
    positionTrend: string;
    aiShareOfImpressions?: {
        period1: number;
        period2: number;
        period3: number;
    };
    aiTrend?: string;
}
export interface ContentDecayDeps {
    fetchAllRows: typeof fetchAllRows;
    fetchGenAiRows: typeof fetchGenAiRows;
}
export declare function contentDecay(deps?: ContentDecayDeps): Promise<DecayingPage[]>;
export {};
