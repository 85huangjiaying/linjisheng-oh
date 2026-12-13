import { createApp } from "./app.js";
import { AnalysisSessionStore } from "./analysis-session.js";
import { loadConfig } from "./config.js";
import { createQwenClient } from "./qwen-client.js";
export function cloudbaseListenOptions(_env) {
    return { host: "0.0.0.0", port: 9000 };
}
export function cloudbaseApiPrefix() { return ""; }
export function startCloudbaseServer(env = process.env) {
    const config = loadConfig(env);
    const allowedOrigins = (env.CORS_ALLOWED_ORIGINS ?? "https://85huangjiaying.github.io,https://linjisheng-test-d4f7yq2t23153dbb-1472795753.tcloudbaseapp.com")
        .split(",")
        .map((origin) => origin.trim())
        .filter(Boolean);
    const app = createApp({
        ark: createQwenClient({
            apiKey: config.qwenApiKey,
            baseUrl: config.qwenBaseUrl,
            visionModel: config.qwenVisionModel,
            textModel: config.qwenTextModel,
            enabled: config.qwenLiveCallsEnabled
        }),
        sessions: new AnalysisSessionStore(config.signingSecret),
        apiPrefix: cloudbaseApiPrefix(),
        allowedOrigins,
        stripOptionalApiPrefix: true
    });
    const { host, port } = cloudbaseListenOptions(env);
    return app.listen(port, host);
}
