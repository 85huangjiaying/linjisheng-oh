import { describe, expect, it } from "vitest";
import { TextHistory } from "../src/history.js";

it("stores only whitelisted text fields", () => {
  const history = new TextHistory();
  const saved = history.save({ price: 29.9, positioning: "quality", creativeDirection: "情人节送礼", claims: ["刷头为长方形"], scripts: [{ id: "1", angle: "送礼", durationSeconds: 30, text: "文案" }], imageUrl: "file:///private.jpg" } as any);
  expect(JSON.stringify(saved)).not.toMatch(/imageUrl|private\.jpg/);
  expect(history.list()).toHaveLength(1);
});
