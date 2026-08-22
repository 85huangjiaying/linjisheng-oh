# 林继生哦哦本机网页版实施计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在用户自己的 Windows 电脑上运行一个仅监听本机地址的网页，上传产品正面、侧面、背面图，调用用户自备的豆包 Key 识别可见事实并生成 8 条合规抖音口播文案。

**Architecture:** 使用 Vite + React 构建单页绿色创作界面，浏览器仅和 `127.0.0.1` 的 Express 服务通信。服务端负责临时图片、豆包调用、可见事实白名单、短期签名分析会话、合规文案过滤和纯文本历史；前端永不接触 Key 或原图历史。

**Tech Stack:** Node.js 20+、TypeScript、Vite、React、Express、Multer（内存上传）、Zod、Vitest、React Testing Library、Supertest、`openai` 兼容 SDK/Fetch 调用火山方舟。

## Global Constraints

- 服务只监听 `127.0.0.1`，不得监听 `0.0.0.0`、局域网或部署公网。
- `.env` 仅由用户本机填写，必须忽略；API Key 不得进入前端包、响应、日志、历史或 Git。
- 必须上传恰好三张图：`front`、`side`、`back`；失败始终保留前端预览与表单。
- 只允许 `image_visible` 的结构、颜色、外观、排布、形状、表面视觉细节进入文案。
- 材质、软硬度、功效/医疗、认证/专利、原产地、数量/规格、销量/评价/比较、库存/名额/限时/截止日期一律不能由图片推断。
- 每次必须返回固定 8 条、角度不重复、目标 30–45 秒的文案；没有用户填写促销信息时禁止所有“限时限量”话术。
- 低价定位以到手价和可见展示切入；品质定位以可见细节与品质感切入；创意方向可以影响场景与表达，但不得变成产品事实。
- 本机历史只保存白名单纯文本字段，不保存图片、URL、路径、二进制、分析会话或 Key。
- 不创建云服务、订阅、自动续费、自动扣费或外网访问能力。

---

## File structure

| Path | Responsibility |
| --- | --- |
| `package.json` | 根目录脚本、工作区依赖和开发命令。 |
| `.gitignore`、`.env.example` | 保护本地 Key，并给用户安全填写模板。 |
| `apps/server/src/index.ts` | 仅绑定 loopback 的 Express 启动入口。 |
| `apps/server/src/config.ts` | 校验环境变量、端口和火山方舟调用配置。 |
| `apps/server/src/types.ts` | 前后端共享的 API 数据结构。 |
| `apps/server/src/image-upload.ts` | 三视图 Multer 内存上传与 MIME/大小校验。 |
| `apps/server/src/ark-client.ts` | 对豆包视觉/文本接口的唯一网络调用层。 |
| `apps/server/src/analysis.ts` | 图片事实提示词、JSON 解析、可见事实过滤、补拍提示。 |
| `apps/server/src/analysis-session.ts` | HMAC 签名并短期保存事实，阻止浏览器伪造卖点。 |
| `apps/server/src/copy.ts` | 8 个固定角度、文案提示词、时长和违禁内容校验。 |
| `apps/server/src/history.ts` | 本机 JSON 文件的纯文本历史白名单读写。 |
| `apps/server/src/app.ts` | API 路由、错误映射和临时内存清理。 |
| `apps/server/tests/*.spec.ts` | 服务端单元/路由/安全回归测试。 |
| `apps/web/src/main.tsx` | React 启动入口。 |
| `apps/web/src/App.tsx` | 页面状态、表单、上传、分析/生成串联、历史抽屉。 |
| `apps/web/src/api.ts` | 仅调用本机 API 的客户端封装。 |
| `apps/web/src/components/*.tsx` | 上传区、设置区、事实卡、文案卡和历史面板。 |
| `apps/web/src/styles.css` | 白底绿色、单列上下滚动的视觉系统。 |
| `apps/web/src/*.test.tsx` | 表单阻断、错误保留、文案复制和历史 UI 测试。 |
| `README.md` | Windows 本机启动、`.env` 填写、成本与停止服务说明。 |

## Task 1: 初始化本机项目与密钥边界

**Files:**
- Create: `package.json`, `tsconfig.json`, `vitest.config.ts`, `.gitignore`, `.env.example`, `README.md`
- Create: `apps/server/src/config.ts`, `apps/server/tests/config.spec.ts`

**Interfaces:**
- Produces: `loadConfig(env): { host: "127.0.0.1"; port: number; arkApiKey: string; arkBaseUrl: string; arkVisionModel: string; arkTextModel: string; signingSecret: string }`.
- Consumes: only `process.env`; no browser-originated configuration.

- [ ] **Step 1: 写失败的配置安全测试**

```ts
it("rejects a missing ARK_API_KEY without echoing a secret", () => {
  expect(() => loadConfig({ ANALYSIS_SIGNING_SECRET: "a".repeat(32) }))
    .toThrow("请在 .env 配置 ARK_API_KEY");
});

it("always forces loopback even if HOST is supplied", () => {
  expect(loadConfig(validEnv({ HOST: "0.0.0.0" })).host).toBe("127.0.0.1");
});
```

- [ ] **Step 2: 运行失败测试**

Run: `npm test -- config.spec.ts`

Expected: FAIL，因为 `loadConfig` 尚不存在。

- [ ] **Step 3: 实现最小配置和项目脚本**

```ts
export function loadConfig(env: NodeJS.ProcessEnv) {
  if (!env.ARK_API_KEY) throw new Error("请在 .env 配置 ARK_API_KEY");
  if (!env.ANALYSIS_SIGNING_SECRET || env.ANALYSIS_SIGNING_SECRET.length < 32) {
    throw new Error("请在 .env 配置至少 32 位 ANALYSIS_SIGNING_SECRET");
  }
  return { host: "127.0.0.1" as const, port: 4179, arkApiKey: env.ARK_API_KEY,
    arkBaseUrl: env.ARK_BASE_URL ?? "https://ark.cn-beijing.volces.com/api/v3",
    arkVisionModel: env.ARK_VISION_MODEL ?? "doubao-seed-1-6-vision-250815",
    arkTextModel: env.ARK_TEXT_MODEL ?? "doubao-seed-2-1-turbo-250528",
    signingSecret: env.ANALYSIS_SIGNING_SECRET };
}
```

Set `.gitignore` to include exactly `.env`, `*.local`, `node_modules`, `dist`, `.data`; put placeholder-only values in `.env.example`; add `npm run dev`, `npm run build`, `npm test`, `npm run check` scripts.

- [ ] **Step 4: 运行测试和静态检查**

Run: `npm test -- config.spec.ts && npm run check`

Expected: PASS。

- [ ] **Step 5: 提交**

```bash
git add package.json tsconfig.json vitest.config.ts .gitignore .env.example README.md apps/server/src/config.ts apps/server/tests/config.spec.ts
git commit -m "chore: scaffold local web generator"
```

## Task 2: 三视图上传和图片分析事实过滤

**Files:**
- Create: `apps/server/src/types.ts`, `apps/server/src/image-upload.ts`, `apps/server/src/ark-client.ts`, `apps/server/src/analysis.ts`
- Create: `apps/server/tests/analysis.spec.ts`, `apps/server/tests/image-upload.spec.ts`

**Interfaces:**
- Produces: `analyzeProduct(images: ThreeViews): Promise<{ claims: VisibleClaim[]; retakeHints: string[] }>`.
- `VisibleClaim` is `{ id: string; text: string; category: "shape" | "color" | "layout" | "surface"; source: "image_visible" }`.
- Consumes: `ArkClient.complete(messages)` and in-memory `front`, `side`, `back` images.

- [ ] **Step 1: 写失败的三视图与禁推断测试**

```ts
it("requires exactly front, side and back image fields", async () => {
  const response = await request(app).post("/api/analyze").attach("front", png);
  expect(response.status).toBe(400);
  expect(response.body.message).toContain("正面、侧面、背面");
});

it("keeps only image_visible structural claims", async () => {
  ark.complete.mockResolvedValue(JSON.stringify({ claims: [
    { text: "刷头为长方形", category: "shape", source: "image_visible" },
    { text: "硅胶手柄", category: "material", source: "image_visible" },
    { text: "护龈", category: "effect", source: "image_visible" }
  ], retakeHints: [] }));
  await expect(analyzeProduct(threeViews)).resolves.toMatchObject({
    claims: [{ text: "刷头为长方形", source: "image_visible" }]
  });
});
```

- [ ] **Step 2: 运行失败测试**

Run: `npm test -- analysis.spec.ts image-upload.spec.ts`

Expected: FAIL，因为路由、类型和过滤器尚不存在。

- [ ] **Step 3: 实现内存上传、豆包适配器和严格过滤**

Multer 使用 `memoryStorage()`，只接受 `image/jpeg`、`image/png`、`image/webp`，单图最大 8 MB；路由验证字段集合刚好为 `front/side/back`。视觉提示词要求结构化 JSON 并明确来源只能为 `image_visible` 或 `needs_confirmation`。`analysis.ts` 使用 Zod 解析，在服务端仅保留 `shape/color/layout/surface` 类别且 source 为 `image_visible` 的短文本，其余项转为补拍/确认提示，绝不把模型自称“可见”的材质、功效、认证或数字放行。

- [ ] **Step 4: 运行测试**

Run: `npm test -- analysis.spec.ts image-upload.spec.ts`

Expected: PASS，并且模拟 Ark 网络调用的请求体不含 `ARK_API_KEY`。

- [ ] **Step 5: 提交**

```bash
git add apps/server/src/types.ts apps/server/src/image-upload.ts apps/server/src/ark-client.ts apps/server/src/analysis.ts apps/server/tests/analysis.spec.ts apps/server/tests/image-upload.spec.ts
git commit -m "feat: analyze three product images safely"
```

## Task 3: 受签名保护的分析会话与 API 路由

**Files:**
- Create: `apps/server/src/analysis-session.ts`, `apps/server/src/app.ts`, `apps/server/src/index.ts`
- Create: `apps/server/tests/analyze-route.spec.ts`, `apps/server/tests/session.spec.ts`

**Interfaces:**
- Produces: `POST /api/analyze` → `{ analysisId: string; claims: VisibleClaim[]; retakeHints: string[] }`.
- Produces: `readAnalysis(analysisId): Promise<VisibleClaim[]>`, valid for 10 minutes and only owned by server memory.
- Consumes: Task 2’s `analyzeProduct` result and Task 1 config signing secret.

- [ ] **Step 1: 写失败的伪造和过期会话测试**

```ts
it("returns a signed analysis id rather than trusting browser claims", async () => {
  const analyzed = await uploadThreeViews(request(app));
  expect(analyzed.body.analysisId).toMatch(/^[A-Za-z0-9_-]{20,}$/);
  expect(analyzed.body).not.toHaveProperty("signingSecret");
});

it("rejects an expired or unknown analysis id", async () => {
  await expect(store.readAnalysis("browser-invented-id")).rejects.toThrow("分析已失效");
});
```

- [ ] **Step 2: 运行失败测试**

Run: `npm test -- analyze-route.spec.ts session.spec.ts`

Expected: FAIL，因为应用和会话仓库尚不存在。

- [ ] **Step 3: 实现会话、路由和统一安全错误**

使用 `crypto.randomUUID()` 加 HMAC-SHA256 的服务端会话记录 `{ claims, expiresAt }`，10 分钟后删除；`/api/analyze` 在请求结束后丢弃 multer buffer 引用。Express 错误响应只返回 `{ message, code }`，将 401/429/余额不足等 Ark 原始错误统一映射为中文可操作提示，不回传上游 body、请求头或 Key。`index.ts` 只能调用 `app.listen(config.port, "127.0.0.1")`。

- [ ] **Step 4: 运行路由测试**

Run: `npm test -- analyze-route.spec.ts session.spec.ts && npm run check`

Expected: PASS；启动测试断言 `127.0.0.1` 为唯一 host。

- [ ] **Step 5: 提交**

```bash
git add apps/server/src/analysis-session.ts apps/server/src/app.ts apps/server/src/index.ts apps/server/tests/analyze-route.spec.ts apps/server/tests/session.spec.ts
git commit -m "feat: protect local analysis sessions"
```

## Task 4: 合规的八条文案生成器

**Files:**
- Create: `apps/server/src/copy.ts`
- Create: `apps/server/tests/copy.spec.ts`, `apps/server/tests/generate-route.spec.ts`
- Modify: `apps/server/src/app.ts`

**Interfaces:**
- Produces: `POST /api/generate` accepting `{ analysisId, price: number, positioning: "low_price" | "quality", creativeDirection?: string }` and returning `{ scripts: Script[] }`.
- `Script` is `{ id: string; angle: string; durationSeconds: number; text: string }`.
- Consumes: `readAnalysis(analysisId)` only; it never accepts browser-provided claims.

- [ ] **Step 1: 写失败的生成与合规测试**

```ts
it("returns exactly eight unique angles and a 30–45 second estimate", async () => {
  const scripts = await generateScripts(inputWithVisibleFacts);
  expect(scripts).toHaveLength(8);
  expect(new Set(scripts.map((s) => s.angle)).size).toBe(8);
  expect(scripts.every((s) => s.durationSeconds >= 30 && s.durationSeconds <= 45)).toBe(true);
});

it("removes unsupported claims and unprovided scarcity", async () => {
  ark.complete.mockResolvedValue(JSON.stringify({ scripts: [{
    angle: "品质定位", text: "硅胶手柄护龈，明天截止仅剩200件，99%好评"
  }] }));
  expect((await generateScripts(inputWithVisibleFacts))[0].text)
    .not.toMatch(/硅胶|护龈|明天截止|仅剩|好评/);
});

it("uses creative direction as a theme without inventing product facts", async () => {
  const valentine = await generateScripts({ ...inputWithVisibleFacts, creativeDirection: "情人节送礼" });
  expect(valentine.some((s) => s.text.includes("情人节"))).toBe(true);
  expect(valentine.join(" ")).not.toContain("德国进口");
});
```

- [ ] **Step 2: 运行失败测试**

Run: `npm test -- copy.spec.ts generate-route.spec.ts`

Expected: FAIL，因为生成器和 `/api/generate` 尚不存在。

- [ ] **Step 3: 实现固定角度、提示词和服务端净化**

定义固定 ID：`visible_detail`、`scenario`、`problem_hook`、`price_value`、`quality_detail`、`gift_theme`、`choice`、`action_close`。每条提示中传入同一份服务端可见事实和精确到手价；低价文案第一句含价格，品质文案第一句含一个可见细节。将模型返回解析成 8 条并强制角度一一对应，按中文字符数 `Math.round(text.length / 4.2)` 估算秒数，超出 30–45 秒的条目要求一次修订。最后执行白名单事实词组核验和禁止模式删除：材质、功效、认证、来源、数量、销售、评价、对比、库存、名额、截止、限时；创意方向仅允许作为原样主题短语出现。

- [ ] **Step 4: 运行生成测试**

Run: `npm test -- copy.spec.ts generate-route.spec.ts`

Expected: PASS；伪造 `{ claims: [...] }` 的生成请求被拒绝或忽略，始终从 `analysisId` 读取事实。

- [ ] **Step 5: 提交**

```bash
git add apps/server/src/copy.ts apps/server/src/app.ts apps/server/tests/copy.spec.ts apps/server/tests/generate-route.spec.ts
git commit -m "feat: generate eight compliant scripts"
```

## Task 5: 纯文本本机历史

**Files:**
- Create: `apps/server/src/history.ts`, `apps/server/tests/history.spec.ts`, `apps/server/tests/history-route.spec.ts`
- Modify: `apps/server/src/app.ts`

**Interfaces:**
- Produces: `GET /api/history`, `POST /api/history`, `DELETE /api/history/:id`.
- `HistoryEntry` is `{ id: string; createdAt: string; price: number; positioning: "low_price" | "quality"; creativeDirection?: string; claims: string[]; scripts: Pick<Script,"id"|"angle"|"durationSeconds"|"text">[] }`.
- Consumes: only validated output from Task 4.

- [ ] **Step 1: 写失败的历史隐私测试**

```ts
it("persists only the text whitelist", async () => {
  const entry = await history.save({ ...validHistory, imageUrl: "file:///secret.jpg", analysisId: "secret-session" } as any);
  expect(JSON.stringify(entry)).not.toMatch(/imageUrl|secret\.jpg|analysisId/);
});

it("lists newest history first and deletes by id", async () => {
  await history.save({ ...validHistory, createdAt: "2026-08-22T10:00:00.000Z" });
  await history.save({ ...validHistory, createdAt: "2026-08-22T11:00:00.000Z" });
  expect((await history.list())[0].createdAt).toContain("11:00");
  await expect(history.remove((await history.list())[0].id)).resolves.toBe(true);
});
```

- [ ] **Step 2: 运行失败测试**

Run: `npm test -- history.spec.ts history-route.spec.ts`

Expected: FAIL，因为历史存储和路由尚不存在。

- [ ] **Step 3: 实现白名单 JSON 历史存储**

存储目录由 `LOCAL_DATA_DIR` 或 `<project>/.data` 决定，首次创建；保存时显式构造 `HistoryEntry`，不展开外来对象。每次写入使用临时文件加原子 rename，列表按 `createdAt` 降序；删除未知 ID 返回 404。路由不接受图片、文件路径、URL 或任何密钥字段。

- [ ] **Step 4: 运行历史测试**

Run: `npm test -- history.spec.ts history-route.spec.ts`

Expected: PASS。

- [ ] **Step 5: 提交**

```bash
git add apps/server/src/history.ts apps/server/src/app.ts apps/server/tests/history.spec.ts apps/server/tests/history-route.spec.ts
git commit -m "feat: store private text-only history"
```

## Task 6: 绿色创作页和受控上传表单

**Files:**
- Create: `apps/web/index.html`, `apps/web/src/main.tsx`, `apps/web/src/App.tsx`, `apps/web/src/api.ts`, `apps/web/src/styles.css`
- Create: `apps/web/src/components/ImageSlots.tsx`, `apps/web/src/components/ProductSettings.tsx`
- Create: `apps/web/src/App.test.tsx`, `apps/web/src/components/ImageSlots.test.tsx`

**Interfaces:**
- Consumes: `analyzeProduct(formData)` client method and API response from Task 3.
- Produces: `App` UI state `{ files: Record<View, File | null>; previews: Record<View, string | null>; price: string; positioning: "" | "low_price" | "quality"; creativeDirection: string; analysis?: AnalyzeResponse }`.

- [ ] **Step 1: 写失败的表单体验测试**

```tsx
it("disables analysis until all three views, price and positioning exist", async () => {
  render(<App />);
  expect(screen.getByRole("button", { name: "开始分析并生成" })).toBeDisabled();
  await uploadAllThreeViews();
  await userEvent.type(screen.getByLabelText("到手价"), "29.9");
  await userEvent.click(screen.getByLabelText("品质"));
  expect(screen.getByRole("button", { name: "开始分析并生成" })).toBeEnabled();
});

it("keeps previews and input after API failure", async () => {
  api.analyzeProduct.mockRejectedValue(new Error("网络暂时不可用，请稍后重试"));
  render(<App />); await fillValidForm(); await userEvent.click(screen.getByText("开始分析并生成"));
  expect(screen.getByAltText("正面预览")).toBeInTheDocument();
  expect(screen.getByDisplayValue("29.9")).toBeInTheDocument();
});
```

- [ ] **Step 2: 运行失败测试**

Run: `npm test -- App.test.tsx ImageSlots.test.tsx`

Expected: FAIL，因为 React 页面尚不存在。

- [ ] **Step 3: 实现单列绿色创作页**

实现白色背景、品牌绿色 `#18A957`、最大 760px 单列、上下滚动。三个可替换上传卡明确标为正面/侧面/背面，并用 `URL.createObjectURL` 本地预览；替换/卸载时 `URL.revokeObjectURL`。设置区包含正数到手价、两个定位单选、创意方向 textarea，顶部固定显示隐私说明。`api.ts` 只发 `FormData` 至相对 `/api/analyze`，任何错误均保留 React 状态。

- [ ] **Step 4: 运行前端测试与构建**

Run: `npm test -- App.test.tsx ImageSlots.test.tsx && npm run build`

Expected: PASS，构建产物中不匹配 `ARK_API_KEY`、`sk-` 或 `.env`。

- [ ] **Step 5: 提交**

```bash
git add apps/web/index.html apps/web/src/main.tsx apps/web/src/App.tsx apps/web/src/api.ts apps/web/src/styles.css apps/web/src/components/ImageSlots.tsx apps/web/src/components/ProductSettings.tsx apps/web/src/App.test.tsx apps/web/src/components/ImageSlots.test.tsx
git commit -m "feat: build local product upload page"
```

## Task 7: 事实卡、八条文案卡和本机历史界面

**Files:**
- Create: `apps/web/src/components/FactCards.tsx`, `apps/web/src/components/ScriptCards.tsx`, `apps/web/src/components/HistoryPanel.tsx`
- Create: `apps/web/src/components/ScriptCards.test.tsx`, `apps/web/src/components/HistoryPanel.test.tsx`
- Modify: `apps/web/src/App.tsx`, `apps/web/src/api.ts`, `apps/web/src/styles.css`

**Interfaces:**
- Consumes: Task 4 `GenerateResponse` and Task 5 history APIs.
- Produces: a result section with exact 8 cards, `copyOne(text)`, `copyAll(scripts)`, `rewriteOne(scriptId)`, and text-only save/load/delete actions.

- [ ] **Step 1: 写失败的结果与历史 UI 测试**

```tsx
it("shows visible facts then eight scripts and copies all script text", async () => {
  render(<App />); await resolveAnalysisAndGeneration();
  expect(screen.getByText("图片可见事实")).toBeInTheDocument();
  expect(screen.getAllByTestId("script-card")).toHaveLength(8);
  await userEvent.click(screen.getByRole("button", { name: "全部复制" }));
  expect(navigator.clipboard.writeText).toHaveBeenCalledWith(expect.stringContaining("【"));
});

it("history view never renders an image URL", async () => {
  api.listHistory.mockResolvedValue([{ ...validHistory, imageUrl: "file:///private.jpg" }]);
  render(<HistoryPanel open />);
  expect(screen.queryByText(/private\.jpg/)).not.toBeInTheDocument();
});
```

- [ ] **Step 2: 运行失败测试**

Run: `npm test -- ScriptCards.test.tsx HistoryPanel.test.tsx`

Expected: FAIL，因为结果和历史组件尚不存在。

- [ ] **Step 3: 实现结果、重写、复制和历史交互**

事实卡只渲染 `source === "image_visible"`。每张文案卡显示角度、`约 N 秒`、可编辑文本、复制和“重写这一条”；重写调用生成接口时使用原 `analysisId` 和同一设置，仅替换对应 angle。全部复制按八张卡顺序形成 `【角度】\n文案`。保存历史只发送 `price/positioning/creativeDirection/claims/scripts`；历史列表允许打开、复制和二次确认删除，并只显示白名单字段。

- [ ] **Step 4: 运行 UI 测试和完整构建**

Run: `npm test && npm run build && npm run check`

Expected: PASS；页面无图片历史、无 API Key、每次展示恰好 8 条。

- [ ] **Step 5: 提交**

```bash
git add apps/web/src/components/FactCards.tsx apps/web/src/components/ScriptCards.tsx apps/web/src/components/HistoryPanel.tsx apps/web/src/App.tsx apps/web/src/api.ts apps/web/src/styles.css apps/web/src/components/ScriptCards.test.tsx apps/web/src/components/HistoryPanel.test.tsx
git commit -m "feat: display compliant scripts and local history"
```

## Task 8: 本机联调、启动说明与发布前验收

**Files:**
- Modify: `README.md`, `package.json`
- Create: `scripts/verify-local.mjs`, `apps/server/tests/e2e-local.spec.ts`

**Interfaces:**
- Consumes: Task 1–7 production build and `.env.example`.
- Produces: `npm run verify:local` 和一个可供用户执行的本机启动流程。

- [ ] **Step 1: 写失败的端到端安全验收测试**

```ts
it("serves the built app only from loopback and rejects missing API key", async () => {
  const server = await startServer({ ARK_API_KEY: "", ANALYSIS_SIGNING_SECRET: "a".repeat(32) });
  await expect(server.ready).rejects.toThrow("请在 .env 配置 ARK_API_KEY");
  expect(server.host).toBe("127.0.0.1");
});
```

- [ ] **Step 2: 运行失败测试**

Run: `npm test -- e2e-local.spec.ts`

Expected: FAIL，直到启动器和静态页面服务完成。

- [ ] **Step 3: 实现启动器、验证脚本和中文 README**

`npm run dev` 同时启动 Vite 和 Node；`npm run start` 只服务已构建的网页和 API；`scripts/verify-local.mjs` 检查 `.env` 未被 git 跟踪、服务 host 是 loopback、构建 JS 无 Key、测试全过。README 必须逐步写明：安装 Node 20+、复制 `.env.example` 为 `.env`、用户本人粘贴 Key、`npm install`、`npm run dev`、打开地址、停止方式 `Ctrl+C`；明确豆包按实际调用从其余额扣费，但本程序不会开通自动续费/云服务。

- [ ] **Step 4: 完整验证**

Run: `npm test && npm run build && npm run check && npm run verify:local && git diff --check`

Expected: 所有命令退出码为 0；本机浏览器可完成三图→事实→8 条文案→历史流程，关闭服务后本机地址不可用。

- [ ] **Step 5: 提交**

```bash
git add README.md package.json scripts/verify-local.mjs apps/server/tests/e2e-local.spec.ts
git commit -m "docs: add local run and verification guide"
```

## Plan self-review

- [x] **设计覆盖：** 三视图、绿色单列页面、可见事实过滤、补拍提示、8 条/时长/差异化、低价与品质打法、创意方向、禁用无依据限时限量、复制/单条重写、纯文本历史、失败保留表单、本机监听、Key 隔离和无自动付费均有对应任务。
- [x] **占位检查：** 已检查计划正文，没有未完成标记或不可执行占位。
- [x] **类型一致性：** `VisibleClaim`、`Script`、`HistoryEntry`、`analysisId`、`positioning` 与后续任务一致；生成始终从服务端会话读取事实。
