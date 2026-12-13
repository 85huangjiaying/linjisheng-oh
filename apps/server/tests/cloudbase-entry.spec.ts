import { describe, expect, it } from "vitest";
import { cloudbaseApiPrefix, cloudbaseListenOptions } from "../src/cloudbase-server.js";

describe("cloudbaseListenOptions", () => {
  it("uses CloudBase HTTP function's required public port", () => {
    expect(cloudbaseListenOptions({})).toEqual({ host: "0.0.0.0", port: 9000 });
  });

  it("accepts the gateway path after CloudBase removes /api", () => {
    expect(cloudbaseApiPrefix()).toBe("");
  });
});
