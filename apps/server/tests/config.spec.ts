import { describe, expect, it } from "vitest";
import { loadConfig } from "../src/config.js";

const validEnv = (extra: Record<string, string> = {}) => ({
  QWEN_API_KEY: "test-key",
  ANALYSIS_SIGNING_SECRET: "a".repeat(32),
  ...extra
});

describe("loadConfig", () => {
  it("rejects a missing QWEN_API_KEY without echoing a secret", () => {
    expect(() => loadConfig({ ANALYSIS_SIGNING_SECRET: "a".repeat(32) }))
      .toThrow("请在 .env 配置 QWEN_API_KEY");
  });

  it("always forces loopback even if HOST is supplied", () => {
    expect(loadConfig(validEnv({ HOST: "0.0.0.0" })).host).toBe("127.0.0.1");
  });

  it("keeps paid model calls disabled until explicitly enabled", () => {
    expect(loadConfig(validEnv()).qwenLiveCallsEnabled).toBe(false);
    expect(loadConfig(validEnv({ QWEN_ENABLE_LIVE_CALLS: "true" })).qwenLiveCallsEnabled).toBe(true);
  });

  it("uses a visual model that is eligible for the free-tier stop mode", () => {
    expect(loadConfig(validEnv()).qwenVisionModel).toBe("qwen3-vl-30b-a3b-instruct");
  });

  it("rejects a signing secret shorter than 32 characters", () => {
    expect(() => loadConfig(validEnv({ ANALYSIS_SIGNING_SECRET: "short" })))
      .toThrow("至少 32 位");
  });
});
