# 林继生哦哦微信小程序 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 构建个人使用的微信小程序，依据产品三视图和已确认事实生成 8 条合规抖音带货口播文案。

**Architecture:** 微信小程序负责图片选择、事实确认、价格/创意表单、文案展示和本地历史；CloudBase 云函数负责保管豆包密钥、调用视觉模型、构造 8 条文案和合规校验。前端绝不保存 API Key，后端以每日/月度限额阻断超量请求。

**Tech Stack:** 微信小程序原生框架、TypeScript、Vitest、CloudBase 云函数（Node.js）、火山方舟 OpenAI 兼容 API、`wx.setStorageSync`。

## Confirmed simplification (overrides earlier claim-confirmation wording)

The user only uploads product images and expects automatic analysis and copy generation. Therefore image-visible claims automatically form the fact card; the UI must not expose accept/edit/delete claim controls. Claims whose source is `needs_confirmation` are excluded from the fact card and copy prompt, rather than being shown for user confirmation. The user only supplies the delivered price, low-price/quality positioning, and optional creative direction. Task 2 must implement `toUsableClaims`, not `toConfirmedClaims`; it returns only claims whose source is `image_visible`.

## Global Constraints

- 小程序名为「林继生哦哦」，白底绿色主色，纵向卡片页面。
- 首版只供个人使用：不做登录、支付、分享、社区、语音、联网搜索、库存同步或后台自动生成。
- 正面、侧面、背面三张产品图必传；图片只用于当次分析，历史不保存图片；只有图片明确可见的卖点自动进入事实卡。
- API Key 仅存在云函数环境变量 `ARK_API_KEY`，不能进入任何小程序文件或日志。
- 只有用户点击生成或单条重生成时可以调用模型。
- 每组固定 8 条、每条 30–45 秒；仅使用图片明确可见事实和用户填写的价格/定位/创意方向。
- 未填真实截止时间和库存/名额时，禁止生成限时限量话术。
- 达到配置的每日/月度调用上限时，后端拒绝新的生成请求。

---

## File structure

- `miniprogram/app.*`：全局样式、入口和底部导航。
- `miniprogram/pages/create/*`：上传、分析、事实确认、生成结果页面。
- `miniprogram/pages/history/*`：本机历史列表与删除。
- `miniprogram/services/api.ts`：云函数请求封装，不含密钥。
- `miniprogram/services/history.ts`：只保存文字历史。
- `miniprogram/utils/claims.ts`：前端事实卡验证与 UI 状态转换。
- `cloudfunctions/analyze-product/*`：多图可见特征提取。
- `cloudfunctions/generate-copy/*`：事实卡、8 个角度、合规校验与次数配额。
- `shared/contracts.ts`：前后端共享请求、响应和事实卡类型。
- `tests/*`：Vitest 单元和契约测试。

## Task 1: Project shell and shared contracts

**Files:**
- Create: `package.json`, `tsconfig.json`, `vitest.config.ts`
- Create: `miniprogram/app.json`, `miniprogram/app.ts`, `miniprogram/app.wxss`
- Create: `shared/contracts.ts`
- Test: `tests/contracts.spec.ts`

**Interfaces:**
- Produces `ProductImageSet`, `Claim`, `ProductBrief`, `CopyScript`, `AnalyzeResponse`, `GenerateRequest`, and `GenerateResponse` for every later task.

- [ ] **Step 1: Write failing contract tests**

```ts
import { validateRequiredViews } from '../shared/contracts';

it('requires front, side and back images', () => {
  expect(validateRequiredViews([{ view: 'front', localId: 'a' }])).toEqual([
    'side', 'back',
  ]);
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npm test -- contracts.spec.ts`

Expected: failure because the contract module does not exist.

- [ ] **Step 3: Implement the typed contract module and app shell**

```ts
export type ProductView = 'front' | 'side' | 'back' | 'detail';
export function validateRequiredViews(images: ProductImageSet): ProductView[] {
  return (['front', 'side', 'back'] as const).filter(
    view => !images.some(image => image.view === view),
  );
}
```

- [ ] **Step 4: Run tests and type checks**

Run: `npm test -- contracts.spec.ts && npx tsc --noEmit`

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add package.json tsconfig.json vitest.config.ts miniprogram shared tests
git commit -m "feat: scaffold Linjisheng mini program"
```

## Task 2: Product image wizard and claim-confirmation UI

**Files:**
- Create: `miniprogram/pages/create/index.{ts,wxml,wxss,json}`
- Create: `miniprogram/utils/claims.ts`
- Test: `tests/claims.spec.ts`

**Interfaces:**
- Consumes `ProductImageSet`, `Claim`, and `validateRequiredViews`.
- Produces `confirmedClaims: Claim[]` and `ProductBrief` input fields.

- [ ] **Step 1: Write failing claim-state tests**

```ts
it('removes unconfirmed claims from a product brief', () => {
  expect(toConfirmedClaims([{ text: '软毛', source: 'needs_confirmation', accepted: false }]))
    .toEqual([]);
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npm test -- claims.spec.ts`

Expected: failure because `toConfirmedClaims` does not exist.

- [ ] **Step 3: Implement image slots and editable claims**

Implement three required image slots, optional detail slots, a disabled “分析产品” button until required views exist, and claim chips with accept/edit/delete actions. Render `image_visible` and `needs_confirmation` sources differently.

- [ ] **Step 4: Run tests and manual simulator check**

Run: `npm test -- claims.spec.ts`

Expected: PASS. In WeChat DevTools, verify removing a claim prevents it from entering the confirmation list.

- [ ] **Step 5: Commit**

```bash
git add miniprogram/pages/create miniprogram/utils/claims tests/claims.spec.ts
git commit -m "feat: add product image and claim wizard"
```

## Task 3: Secure multi-image analysis cloud function

**Files:**
- Create: `cloudfunctions/analyze-product/index.ts`
- Create: `cloudfunctions/analyze-product/prompt.ts`
- Create: `cloudfunctions/analyze-product/response.ts`
- Test: `tests/analyze-product.spec.ts`

**Interfaces:**
- Consumes `{ images: Array<{ url: string; view: ProductView }> }`.
- Produces `AnalyzeResponse { claims: Claim[]; retakeHints: string[] }`.

- [ ] **Step 1: Write failing response-normalization tests**

```ts
it('marks material assumptions as needs_confirmation', () => {
  expect(normalizeClaim({ text: 'PBT刷毛', evidence: 'inferred' }).source)
    .toBe('needs_confirmation');
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npm test -- analyze-product.spec.ts`

Expected: failure because the function module does not exist.

- [ ] **Step 3: Implement model adapter and strict extraction prompt**

Read `ARK_API_KEY`, `ARK_BASE_URL`, and `ARK_MODEL` only from cloud-function environment variables. Send front/side/back/detail images to the visual model. Request JSON claims with `image_visible` or `needs_confirmation`, never infer material, softness, certification, quantity, medical benefit or price.

- [ ] **Step 4: Run tests with a mocked Ark client**

Run: `npm test -- analyze-product.spec.ts`

Expected: PASS; assert the serialized request never contains `ARK_API_KEY`.

- [ ] **Step 5: Commit**

```bash
git add cloudfunctions/analyze-product tests/analyze-product.spec.ts
git commit -m "feat: analyze product views securely"
```

## Task 4: Fact card, price strategies and compliant eight-script generator

**Files:**
- Create: `cloudfunctions/generate-copy/index.ts`
- Create: `cloudfunctions/generate-copy/angles.ts`
- Create: `cloudfunctions/generate-copy/prompt.ts`
- Create: `cloudfunctions/generate-copy/compliance.ts`
- Test: `tests/generate-copy.spec.ts`

**Interfaces:**
- Consumes `GenerateRequest { brief: ProductBrief; regenerateAngle?: CopyAngle }`.
- Produces `GenerateResponse { scripts: CopyScript[]; blockedReasons: string[] }`.

- [ ] **Step 1: Write failing generator rule tests**

```ts
it('returns all eight distinct angles for a complete brief', () => {
  expect(buildAngles()).toHaveLength(8);
  expect(new Set(buildAngles()).size).toBe(8);
});

it('strips scarcity language without verified promotion data', () => {
  expect(enforceCompliance('明天截止，仅剩200件', baseBrief)).not.toMatch(/明天截止|仅剩200/);
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npm test -- generate-copy.spec.ts`

Expected: failure because generator modules do not exist.

- [ ] **Step 3: Implement the price-strategy prompt and post-checker**

Use one shared `ProductBrief` for all scripts. Low-price prompts open with real price contrast and visible details; quality prompts lead with proven design/experience and gift/self-reward value. Permit deadline/inventory text only when `promotion.endsAt` and `promotion.stockOrQuota` are supplied. Enforce 8 fixed angles and 30–45 second target length.

- [ ] **Step 4: Run tests with mock model output**

Run: `npm test -- generate-copy.spec.ts`

Expected: PASS; test low-price, quality, Valentine creative direction and absent-promotion cases.

- [ ] **Step 5: Commit**

```bash
git add cloudfunctions/generate-copy tests/generate-copy.spec.ts
git commit -m "feat: generate compliant eight-script copy"
```

## Task 5: Creation form, result cards and regeneration

**Files:**
- Modify: `miniprogram/pages/create/index.*`
- Create: `miniprogram/services/api.ts`
- Create: `miniprogram/components/copy-card/*`
- Test: `tests/create-flow.spec.ts`

**Interfaces:**
- Consumes `AnalyzeResponse`, `GenerateRequest`, and `GenerateResponse`.
- Produces editable `CopyScript` cards and a regenerate request with the same `ProductBrief`.

- [ ] **Step 1: Write failing flow tests**

```ts
it('does not call generation without price and confirmed claims', async () => {
  await expect(canGenerate({ price: '', claims: [] })).resolves.toBe(false);
});

it('preserves the shared brief when one angle is regenerated', () => {
  expect(makeRegenerateRequest(brief, 'gift_or_reward').brief).toEqual(brief);
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npm test -- create-flow.spec.ts`

Expected: failure because UI flow helpers do not exist.

- [ ] **Step 3: Implement form validation and result cards**

Add required price and positioning controls, optional creative-direction input, loading/error states, copy-to-clipboard, inline edit, group regeneration and one-angle regeneration. Reuse the confirmed fact card for every request.

- [ ] **Step 4: Run tests and simulator flow**

Run: `npm test -- create-flow.spec.ts`

Expected: PASS. In DevTools, test the full journey using mocked responses.

- [ ] **Step 5: Commit**

```bash
git add miniprogram/pages/create miniprogram/components miniprogram/services tests/create-flow.spec.ts
git commit -m "feat: add copy creation and regeneration UI"
```

## Task 6: Local text-only history

**Files:**
- Create: `miniprogram/pages/history/index.{ts,wxml,wxss,json}`
- Create: `miniprogram/services/history.ts`
- Test: `tests/history.spec.ts`

**Interfaces:**
- Consumes completed `ProductBrief` and `CopyScript[]`.
- Produces a text-only `HistoryEntry` stored with `wx.setStorageSync`.

- [ ] **Step 1: Write failing storage tests**

```ts
it('persists text results but never image identifiers', () => {
  const entry = toHistoryEntry(completedTask);
  expect(JSON.stringify(entry)).not.toContain('localId');
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npm test -- history.spec.ts`

Expected: failure because the history module does not exist.

- [ ] **Step 3: Implement history list, detail and deletion**

Persist only summary, claims, price, positioning, creative direction and scripts. List newest first; support open, copy and deletion with a confirmation dialog.

- [ ] **Step 4: Run tests and clear-storage simulator check**

Run: `npm test -- history.spec.ts`

Expected: PASS; confirm deleted entry cannot be retrieved from the storage key.

- [ ] **Step 5: Commit**

```bash
git add miniprogram/pages/history miniprogram/services/history tests/history.spec.ts
git commit -m "feat: add private text-only history"
```

## Task 7: Usage limits, error handling and release verification

**Files:**
- Create: `cloudfunctions/shared/usage-limit.ts`
- Modify: `cloudfunctions/analyze-product/index.ts`
- Modify: `cloudfunctions/generate-copy/index.ts`
- Create: `tests/usage-limit.spec.ts`
- Create: `README.md`

**Interfaces:**
- Consumes a user/device quota key and configured `DAILY_GENERATION_LIMIT` / `MONTHLY_GENERATION_LIMIT`.
- Produces `{ allowed: boolean; remaining: number; reason?: 'daily_limit' | 'monthly_limit' }`.

- [ ] **Step 1: Write failing quota tests**

```ts
it('blocks a request after the daily generation limit', () => {
  const limiter = createLimiter({ daily: 1, monthly: 10 });
  limiter.consume('personal-device');
  expect(limiter.check('personal-device')).toMatchObject({ allowed: false, reason: 'daily_limit' });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npm test -- usage-limit.spec.ts`

Expected: failure because the limit module does not exist.

- [ ] **Step 3: Implement limits and safe error mapping**

Count only generation requests, not local editing. Return user-facing errors for missing images, unclear images, model failure, timeout and quota limits. Do not expose raw provider responses, API keys or image URLs in errors/logs.

- [ ] **Step 4: Run full verification**

Run: `npm test && npx tsc --noEmit`

Expected: PASS. In DevTools, verify the full mocked happy path and quota-blocked path.

- [ ] **Step 5: Commit**

```bash
git add cloudfunctions miniprogram tests README.md
git commit -m "feat: add usage safeguards and deployment guide"
```

## Review checklist

- Every feature in `2026-08-21-linjisheng-mini-program-final-design.md` maps to Tasks 1–7.
- All no-promotion paths are covered by Task 4 tests.
- API key isolation is covered by Task 3 and documented in Task 7.
- No task requires images in local history, background generation, voice, search, payment, sharing or inventory synchronization.
