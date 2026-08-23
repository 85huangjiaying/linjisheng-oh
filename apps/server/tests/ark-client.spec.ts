import { describe, expect, it, vi } from "vitest";
import { createArkClient } from "../src/ark-client.js";

it("sends images and authorization only in the server request", async () => {
  const fetcher = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ choices: [{ message: { content: "{}" } }] }) });
  const client = createArkClient({ apiKey: "secret-key", baseUrl: "https://example.test", visionModel: "vision", textModel: "text" }, fetcher as typeof fetch);
  await client.complete("识别图片", [{ buffer: Buffer.from("x"), mimetype: "image/jpeg" }]);
  expect(fetcher.mock.calls[0][0]).toBe("https://example.test/chat/completions");
  expect(JSON.stringify(fetcher.mock.calls[0][1].body)).not.toContain("secret-key");
  expect(fetcher.mock.calls[0][1].headers.Authorization).toBe("Bearer secret-key");
});
