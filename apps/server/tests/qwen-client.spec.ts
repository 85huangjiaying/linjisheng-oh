import { expect, it, vi } from "vitest";
import { createQwenClient } from "../src/qwen-client.js";

it("sends a product image to Qwen without serializing the API key", async () => {
  const fetcher = vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ choices: [{ message: { content: "{}" } }] })
  });
  const client = createQwenClient({
    apiKey: "qwen-secret-key",
    baseUrl: "https://example.test/compatible-mode/v1",
    visionModel: "vision-model",
    textModel: "text-model"
  }, fetcher as typeof fetch);

  await client.complete("识别图片", [{ buffer: Buffer.from("photo"), mimetype: "image/jpeg" }]);

  expect(fetcher.mock.calls[0][0]).toBe("https://example.test/compatible-mode/v1/chat/completions");
  expect(fetcher.mock.calls[0][1].headers.Authorization).toBe("Bearer qwen-secret-key");
  expect(JSON.stringify(fetcher.mock.calls[0][1].body)).not.toContain("qwen-secret-key");
  expect(fetcher.mock.calls[0][1].body).toContain("data:image/jpeg;base64,cGhvdG8=");
});

it("stops on Qwen quota or permission errors without exposing provider details", async () => {
  for (const status of [401, 403, 404, 429]) {
    const client = createQwenClient({
      apiKey: "test-key",
      baseUrl: "https://example.test/compatible-mode/v1",
      visionModel: "vision-model",
      textModel: "text-model"
    }, vi.fn().mockResolvedValue({ ok: false, status }) as typeof fetch);
    await expect(client.complete("x")).rejects.toThrow("千问免费额度、权限或模型暂不可用");
  }
});

it("stops on a Qwen network error instead of retrying", async () => {
  const fetcher = vi.fn().mockRejectedValue(new Error("offline"));
  const client = createQwenClient({
    apiKey: "test-key",
    baseUrl: "https://example.test/compatible-mode/v1",
    visionModel: "vision-model",
    textModel: "text-model"
  }, fetcher as typeof fetch);

  await expect(client.complete("x")).rejects.toThrow("千问网络暂不可用");
  expect(fetcher).toHaveBeenCalledTimes(1);
});

it("does not send a request while the paid-call safety switch is off", async () => {
  const fetcher = vi.fn();
  const client = createQwenClient({
    apiKey: "test-key",
    baseUrl: "https://example.test/compatible-mode/v1",
    visionModel: "vision-model",
    textModel: "text-model",
    enabled: false
  }, fetcher as typeof fetch);

  await expect(client.complete("x")).rejects.toThrow("安全模式已关闭千问实时调用");
  expect(fetcher).not.toHaveBeenCalled();
});
