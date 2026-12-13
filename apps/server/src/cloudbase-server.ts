import { createApp } from "./app.js";
import { AnalysisSessionStore } from "./analysis-session.js";
import { loadConfig } from "./config.js";
import { createQwenClient } from "./qwen-client.js";

export function cloudbaseListenOptions(_env: NodeJS.ProcessEnv) {
  return { host: "0.0.0.0", port: 9000 } as const;
}

export function cloudbaseApiPrefix() { return ""; }

export function startCloudbaseServer(env: NodeJS.ProcessEnv = process.env) {
  const config = loadConfig(env);
  const app = createApp({
    ark: createQwenClient({
      apiKey: config.qwenApiKey,
      baseUrl: config.qwenBaseUrl,
      visionModel: config.qwenVisionModel,
      textModel: config.qwenTextModel,
      enabled: config.qwenLiveCallsEnabled
    }),
    sessions: new AnalysisSessionStore(config.signingSecret),
    apiPrefix: cloudbaseApiPrefix()
  });
  const { host, port } = cloudbaseListenOptions(env);
  return app.listen(port, host);
}
