import { AnalysisSessionStore } from "./analysis-session.js";
import { TextHistory } from "./history.js";
import type { ArkClient } from "./types.js";
export type AppDependencies = {
    ark: ArkClient;
    sessions: AnalysisSessionStore;
    history?: TextHistory;
    apiPrefix?: string;
    allowedOrigins?: string[];
    stripOptionalApiPrefix?: boolean;
};
export declare function createApp({ ark, sessions, history, apiPrefix, allowedOrigins, stripOptionalApiPrefix }: AppDependencies): import("express-serve-static-core").Express;
