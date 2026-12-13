import type { ArkClient } from "./types.js";
type QwenOptions = {
    apiKey: string;
    baseUrl: string;
    visionModel: string;
    textModel: string;
    enabled?: boolean;
};
export declare function createQwenClient(options: QwenOptions, fetcher?: typeof fetch): ArkClient;
export {};
