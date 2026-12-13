import type { ArkClient } from "./types.js";
type ArkOptions = {
    apiKey: string;
    baseUrl: string;
    visionModel: string;
    textModel: string;
};
export declare function createArkClient(options: ArkOptions, fetcher?: typeof fetch): ArkClient;
export {};
