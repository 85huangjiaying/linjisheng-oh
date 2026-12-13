export type LocalConfig = {
    host: "127.0.0.1";
    port: number;
    qwenApiKey: string;
    qwenBaseUrl: string;
    qwenVisionModel: string;
    qwenTextModel: string;
    qwenLiveCallsEnabled: boolean;
    signingSecret: string;
};
export declare function loadConfig(env: NodeJS.ProcessEnv): LocalConfig;
