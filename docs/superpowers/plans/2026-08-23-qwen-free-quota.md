# 千问免费额度接入 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 将本机口播生成器从豆包切换为千问视觉接口，免费额度、权限或网络异常时停止请求而不自动付费。

**Architecture:** 新增独立千问客户端，保持现有 `complete(prompt, images)` 接口，所以图片事实过滤、8 条文案和历史记录无需改动。配置只读取本机 `QWEN_API_KEY`，入口只建立千问客户端。

**Tech Stack:** Node.js 20、TypeScript、Express、Vitest、阿里云百炼 OpenAI 兼容接口。

## Global Constraints

- 密钥仅从本机 `.env` 读取，绝不进入浏览器、HTTP 响应或日志。
- 不开通 Token Plan、订阅、充值、自动续费或自动购买。
- 仅把图片可见事实用于文案。
- 出错即停，不自动重试、回退或调用任何支付接口。

---

### Task 1: 千问配置和客户端

**Files:**
- Create: `apps/server/src/qwen-client.ts`
- Modify: `apps/server/src/config.ts`
- Modify: `apps/server/src/index.ts`
- Test: `apps/server/tests/config.spec.ts`
- Test: `apps/server/tests/qwen-client.spec.ts`

**Interfaces:**
- Produces: `createQwenClient({ apiKey, baseUrl, visionModel, textModel }, fetcher): ArkClient`。
- Produces: `LocalConfig.qwenApiKey`, `qwenBaseUrl`, `qwenVisionModel`, `qwenTextModel`。

- [ ] **Step 1: 写失败测试**

```ts
expect(() => loadConfig({ ANALYSIS_SIGNING_SECRET: "x".repeat(32) }))
  .toThrow("请在 .env 配置 QWEN_API_KEY");
await createQwenClient(options, fetcher).complete("识别图片", [jpeg]);
expect(fetcher.mock.calls[0][0]).toContain("/compatible-mode/v1/chat/completions");
expect(fetcher.mock.calls[0][1].headers.Authorization).toBe("Bearer test-key");
expect(fetcher.mock.calls[0][1].body).not.toContain("test-key");
```

- [ ] **Step 2: 运行失败测试**

Run: `npm test -- --run apps/server/tests/config.spec.ts apps/server/tests/qwen-client.spec.ts`

Expected: FAIL，因为现有配置要求 `ARK_API_KEY`，且尚不存在 `qwen-client.ts`。

- [ ] **Step 3: 最小实现**

`createQwenClient` 使用 `POST {baseUrl}/chat/completions`、仅在 Authorization 请求头携带密钥、将三张图片编码为 data URL。`loadConfig` 只验证 `QWEN_API_KEY` 与签名密钥；`index.ts` 改为建立该客户端。默认视觉模型 `qwen-vl-max`、文字模型 `qwen-plus`，模型与业务空间端点均可通过环境变量覆盖。

- [ ] **Step 4: 运行通过测试**

Run: `npm test -- --run apps/server/tests/config.spec.ts apps/server/tests/qwen-client.spec.ts`

Expected: PASS，图片 data URL 正确、密钥不在请求体。

- [ ] **Step 5: 提交**

Run: `git add apps/server/src apps/server/tests && git commit -m "feat: switch local generator to qwen"`

### Task 2: 停止式错误处理和回归

**Files:**
- Modify: `apps/server/src/qwen-client.ts`
- Modify: `apps/server/tests/qwen-client.spec.ts`
- Test: `apps/server/tests/analysis.spec.ts`
- Test: `apps/server/tests/generate-route.spec.ts`

**Interfaces:**
- Produces: 不泄露上游信息的错误：额度/权限/模型不可用、网络不可用、无有效结果。

- [ ] **Step 1: 写失败测试**

```ts
for (const status of [401, 403, 404, 429]) {
  const client = createQwenClient(options, vi.fn().mockResolvedValue(new Response("{}", { status })));
  await expect(client.complete("x")).rejects.toThrow("千问免费额度、权限或模型暂不可用");
}
await expect(createQwenClient(options, vi.fn().mockRejectedValue(new Error("offline"))).complete("x"))
  .rejects.toThrow("千问网络暂不可用");
```

- [ ] **Step 2: 运行失败测试**

Run: `npm test -- --run apps/server/tests/qwen-client.spec.ts`

Expected: FAIL，因为尚无千问错误分类。

- [ ] **Step 3: 最小实现**

把 HTTP 401/403/404/429 统一转为“千问免费额度、权限或模型暂不可用；本次已停止，请检查百炼控制台。”；其它 HTTP 和网络失败转为“本次已停止”的中文提示。禁止自动重试、回退或支付调用。

- [ ] **Step 4: 全量验证**

Run: `npm test && npm run check && npm run build`

Expected: PASS；事实过滤、签名会话和 8 条文案的既有测试仍通过。

- [ ] **Step 5: 提交**

Run: `git add apps/server/src/qwen-client.ts apps/server/tests/qwen-client.spec.ts && git commit -m "fix: stop safely on qwen quota errors"`

### Task 3: 本机交接

**Files:**
- Modify: `README.md`
- Modify: `.env.example`（若存在；只放变量名，不放真实密钥）

- [ ] **Step 1: 补充启动说明**

说明 `QWEN_API_KEY`、可选模型变量、`npm run dev`，并明确无需开通 Token Plan，额度/模型问题时网站停止而不会自动购买。

- [ ] **Step 2: 本机验证**

Run: `npm run check && npm run dev`

Expected: 本机页面正常启动；无效密钥、无模型权限或网络错误都保留图片预览且显示停止提示。

- [ ] **Step 3: 提交**

Run: `git add README.md .env.example && git commit -m "docs: explain local qwen setup"`
