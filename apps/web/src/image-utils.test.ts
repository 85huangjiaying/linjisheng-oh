import { describe, expect, it } from "vitest";
import { resizeDimensions } from "./image-utils.js";

describe("resizeDimensions", () => {
  it("keeps a phone photo within the upload size limit without changing its shape", () => {
    expect(resizeDimensions(4032, 3024)).toEqual({ width: 1600, height: 1200 });
  });

  it("does not enlarge a small product photo", () => {
    expect(resizeDimensions(1200, 900)).toEqual({ width: 1200, height: 900 });
  });
});
