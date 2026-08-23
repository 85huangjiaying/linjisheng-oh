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

const DEFAULT_BASE_URL = "https://dashscope.aliyuncs.com/compatible-mode/v1";
const DEFAULT_VISION_MODEL = "qwen3-vl-30b-a3b-instruct";
const DEFAULT_TEXT_MODEL = "qwen-plus";

export function loadConfig(env: NodeJS.ProcessEnv): LocalConfig {
  if (!env.QWEN_API_KEY) {
    throw new Error("请在 .env 配置 QWEN_API_KEY");
  }

  if (!env.ANALYSIS_SIGNING_SECRET || env.ANALYSIS_SIGNING_SECRET.length < 32) {
    throw new Error("请在 .env 配置至少 32 位 ANALYSIS_SIGNING_SECRET");
  }

  const parsedPort = Number(env.PORT ?? 4179);
  if (!Number.isInteger(parsedPort) || parsedPort < 1 || parsedPort > 65535) {
    throw new Error("PORT 必须是 1 到 65535 的整数");
  }

  return {
    host: "127.0.0.1",
    port: parsedPort,
    qwenApiKey: env.QWEN_API_KEY,
    qwenBaseUrl: env.QWEN_BASE_URL ?? DEFAULT_BASE_URL,
    qwenVisionModel: env.QWEN_VISION_MODEL ?? DEFAULT_VISION_MODEL,
    qwenTextModel: env.QWEN_TEXT_MODEL ?? DEFAULT_TEXT_MODEL,
    qwenLiveCallsEnabled: env.QWEN_ENABLE_LIVE_CALLS === "true",
    signingSecret: env.ANALYSIS_SIGNING_SECRET
  };
}
