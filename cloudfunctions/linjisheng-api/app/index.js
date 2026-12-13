import "dotenv/config";
import { createQwenClient } from "./qwen-client.js";
import { createApp } from "./app.js";
import { AnalysisSessionStore } from "./analysis-session.js";
import { loadConfig } from "./config.js";
const config = loadConfig(process.env);
const ark = createQwenClient({
    apiKey: config.qwenApiKey,
    baseUrl: config.qwenBaseUrl,
    visionModel: config.qwenVisionModel,
    textModel: config.qwenTextModel,
    enabled: config.qwenLiveCallsEnabled
});
const app = createApp({ ark, sessions: new AnalysisSessionStore(config.signingSecret) });
app.listen(config.port, config.host, () => {
    console.log(`林继生哦哦已在 http://${config.host}:${config.port} 启动`);
});
