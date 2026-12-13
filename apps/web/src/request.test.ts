import { afterEach, describe, expect, it, vi } from "vitest";
import { postJson } from "./request.js";

class SuccessfulRequest {
  status = 200;
  responseText = '{"analysisId":"checked"}';
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  open() {}
  setRequestHeader() {}
  send() { this.onload?.(); }
}

class FailingRequest extends SuccessfulRequest {
  send() { this.onerror?.(); }
}

describe("postJson", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("returns the JSON response after a browser upload completes", async () => {
    vi.stubGlobal("XMLHttpRequest", SuccessfulRequest);
    await expect(postJson<{ analysisId: string }>("https://api.example.com/analyze", new FormData()))
      .resolves.toEqual({ analysisId: "checked" });
  });

  it("shows a Chinese compatibility message when the mobile browser rejects the request", async () => {
    vi.stubGlobal("XMLHttpRequest", FailingRequest);
    await expect(postJson("https://api.example.com/analyze", new FormData()))
      .rejects.toThrow("手机微信暂时无法连接生成服务");
  });
});
