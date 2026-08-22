import "dotenv/config";
import { createArkClient } from "./ark-client.js";
import { createApp } from "./app.js";
import { AnalysisSessionStore } from "./analysis-session.js";
import { loadConfig } from "./config.js";

const config = loadConfig(process.env);
const ark = createArkClient({
  apiKey: config.arkApiKey,
  baseUrl: config.arkBaseUrl,
  visionModel: config.arkVisionModel,
  textModel: config.arkTextModel
});
const app = createApp({ ark, sessions: new AnalysisSessionStore(config.signingSecret) });

app.listen(config.port, config.host, () => {
  console.log(`林继生哦哦已在 http://${config.host}:${config.port} 启动`);
});
