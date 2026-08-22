export type LocalConfig = {
  host: "127.0.0.1";
  port: number;
  arkApiKey: string;
  arkBaseUrl: string;
  arkVisionModel: string;
  arkTextModel: string;
  signingSecret: string;
};

const DEFAULT_BASE_URL = "https://ark.cn-beijing.volces.com/api/v3";
const DEFAULT_VISION_MODEL = "doubao-seed-1-6-vision-250815";
const DEFAULT_TEXT_MODEL = "doubao-seed-2-1-turbo-250528";

export function loadConfig(env: NodeJS.ProcessEnv): LocalConfig {
  if (!env.ARK_API_KEY) {
    throw new Error("请在 .env 配置 ARK_API_KEY");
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
    arkApiKey: env.ARK_API_KEY,
    arkBaseUrl: env.ARK_BASE_URL ?? DEFAULT_BASE_URL,
    arkVisionModel: env.ARK_VISION_MODEL ?? DEFAULT_VISION_MODEL,
    arkTextModel: env.ARK_TEXT_MODEL ?? DEFAULT_TEXT_MODEL,
    signingSecret: env.ANALYSIS_SIGNING_SECRET
  };
}
