import { fetchAllRows, fetchGenAiRows } from "../analytics.js";
import { BreakdownVerdict } from "../genai/split.js";
interface TrafficDrop {
    page: string;
    currentClicks: number;
    priorClicks: number;
    clickChange: number;
    currentPosition: number;
    priorPosition: number;
    positionChange: number;
    diagnosis: string;
    aiAnswers?: {
        priorShareOfImpressions: number;
        currentShareOfImpressions: number;
        clicksMovedWithAiShare: number;
        verdict: BreakdownVerdict;
    };
}
export declare const AI_ANSWERS_DIAGNOSIS = "AI answers (more of this page's appearances were inside AI answers, where it is clicked less)";
export declare const AI_ANSWERS_DIAGNOSIS_FEWER = "AI answers (fewer of this page's appearances were inside AI answers, where it is clicked more)";
export interface TrafficDropsDeps {
    fetchAllRows: typeof fetchAllRows;
    fetchGenAiRows: typeof fetchGenAiRows;
}
export declare function trafficDrops(days?: number, deps?: TrafficDropsDeps): Promise<TrafficDrop[]>;
export {};
