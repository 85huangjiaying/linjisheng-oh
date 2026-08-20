# 林继生哦哦个人版微信小程序 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (\`- [ ]\`) syntax for tracking.

**Goal:** Build a private green WeChat Mini Program that transforms product images, confirmed facts, delivered price, price positioning, and optional creative direction into exactly eight compliant 30–45 second Douyin sales scripts.

**Architecture:** The native TypeScript Mini Program owns the vertical wizard, result cards, and local history. CloudBase functions call a configurable OpenAI-compatible vision/text API through a server-only adapter, validate structured JSON, and return image-analysis claims or scripts. API keys never enter the Mini Program.

**Tech Stack:** WeChat Mini Program native TypeScript/WXML/WXSS, CloudBase functions on Node.js/TypeScript, Vitest, miniprogram-simulate.

## Global Constraints

- Product name is \`林继生哦哦\`; interface is simple, green, and vertically scrollable.
- Personal-use v1 has no login, payment, sharing, voice input, search, inventory/activity sync, or public community.
- Front, side, and back images are required; detail images are optional.
- Delivered price and \`budget\` or \`premium\` positioning are required before generation.
- Exactly eight scripts share confirmed facts but use distinct angles.
- Creative direction is optional text and cannot override facts or compliance.
- Do not generate unsupported material/function claims, medical claims, absolute claims, false price comparison, or unverified time/quantity scarcity.
- Local history stores text only; product images are not saved into history.

---

## File Structure

\`\`\`text
miniprogram/
  app.ts, app.json, app.wxss              # CloudBase init, routing, green tokens
  domain/product.ts                        # Product, claim, result contracts
  domain/validation.ts                     # Required-image/price validation
  domain/script.ts                         # Eight fixed angle IDs
  services/cloud.ts                        # Typed cloud-function wrapper
  services/history.ts                      # wx local-storage adapter
  pages/create/                            # Upload → analyse → confirm wizard
  pages/result/                            # Eight cards, copy/edit/regenerate
  pages/history/                           # Private local history
cloudfunctions/
  shared/ai.ts                             # Server-only model adapter
  shared/json.ts                           # Strict JSON parser
  shared/analysisPrompt.ts                 # Vision-analysis prompt
  shared/scriptPrompt.ts                   # Script-generation prompt
  shared/compliance.ts                     # Generated-copy guard
  analyzeProduct/index.ts
  generateScripts/index.ts
tests/domain/, tests/cloud/, tests/pages/, tests/integration/
\`\`\`

### Task 1: Scaffold the Mini Program and test harness

**Files:**
- Create: \`package.json\`, \`tsconfig.json\`, \`vitest.config.ts\`, \`project.config.json\`
- Create: \`miniprogram/app.ts\`, \`miniprogram/app.json\`, \`miniprogram/app.wxss\`
- Create: \`miniprogram/pages/{create,result,history}/index.{ts,wxml,wxss,json}\`
- Test: \`tests/pages/app-smoke.test.ts\`

**Interfaces:**
- Produces the \`create\`, \`result\`, and \`history\` routes and the \`npm test\` command used by every later task.

- [ ] **Step 1: Write the failing route test**

\`\`\`ts
import appConfig from '../../miniprogram/app.json';

it('registers the application pages', () => {
  expect(appConfig.pages).toEqual([
    'pages/create/index',
    'pages/result/index',
    'pages/history/index',
  ]);
});
\`\`\`

- [ ] **Step 2: Run it to verify failure**

Run: \`npm test -- tests/pages/app-smoke.test.ts\`

Expected: FAIL because the project manifest does not exist.

- [ ] **Step 3: Implement the minimal shell**

Create a native Mini Program manifest with the three routes, title \`林继生哦哦\`, and navigation bar color \`#16864A\`. Initialize \`wx.cloud\` in \`app.ts\` when available. Define reusable green, pale-green, white, error-red, and muted-text tokens in \`app.wxss\`; each page must allow vertical scrolling.

- [ ] **Step 4: Run it to verify success**

Run: \`npm test -- tests/pages/app-smoke.test.ts\`

Expected: PASS.

- [ ] **Step 5: Commit**

\`\`\`bash
git add package.json tsconfig.json vitest.config.ts project.config.json miniprogram tests/pages/app-smoke.test.ts
git commit -m "feat: scaffold Linjisheng mini program"
\`\`\`

### Task 2: Define product, claim, and eight-script contracts

**Files:**
- Create: \`miniprogram/domain/product.ts\`, \`miniprogram/domain/script.ts\`, \`miniprogram/domain/validation.ts\`
- Test: \`tests/domain/validation.test.ts\`, \`tests/domain/script.test.ts\`

**Interfaces:**
- Produces \`ProductBrief\`, \`CandidateClaim\`, \`GenerateScriptsRequest\`, \`ScriptVariant\`, \`PricePositioning\`, \`SCRIPT_ANGLES\`, and \`validateGenerationBrief()\`.

- [ ] **Step 1: Write failing type-behavior tests**

\`\`\`ts
expect(validateGenerationBrief({ ...baseBrief, deliveredPrice: null }))
  .toEqual({ ok: false, field: 'deliveredPrice' });
expect(SCRIPT_ANGLES.map((angle) => angle.id)).toEqual([
  'price_value', 'head_detail', 'bristle_detail', 'handle_comfort',
  'daily_replacement', 'scenario', 'gift_or_reward', 'comparison_avoidance',
]);
\`\`\`

- [ ] **Step 2: Run the tests to verify failure**

Run: \`npm test -- tests/domain/validation.test.ts tests/domain/script.test.ts\`

Expected: FAIL because the domain modules do not exist.

- [ ] **Step 3: Implement the contract and validators**

\`\`\`ts
export type PricePositioning = 'budget' | 'premium';
export type ViewRole = 'front' | 'side' | 'back' | 'detail';
export interface CandidateClaim {
  id: string; label: string;
  evidence: 'visible' | 'needs_confirmation';
  selected: boolean;
}
export interface ProductBrief {
  imageFileIds: Record<ViewRole, string[]>;
  confirmedClaims: string[];
  deliveredPrice: number | null;
  positioning: PricePositioning | null;
  creativeDirection: string;
}
export interface ScriptVariant {
  id: string; angleId: string; title: string; openingHook: string;
  shootingNotes: string[]; script: string; complianceNotes: string[];
}
export interface GenerateScriptsRequest {
  confirmedClaims: string[]; deliveredPrice: number;
  positioning: PricePositioning; creativeDirection: string;
  angleIds?: string[];
}
\`\`\`

Require one file per front/side/back slot, a positive delivered price, a selected positioning, at least one confirmed claim, and creative direction no longer than 500 trimmed characters.

- [ ] **Step 4: Run the tests to verify success**

Run: \`npm test -- tests/domain/validation.test.ts tests/domain/script.test.ts\`

Expected: PASS.

- [ ] **Step 5: Commit**

\`\`\`bash
git add miniprogram/domain tests/domain
git commit -m "feat: define product brief and script contracts"
\`\`\`

### Task 3: Build the image upload, analysis, and confirmation wizard

**Files:**
- Modify: \`miniprogram/pages/create/index.{ts,wxml,wxss,json}\`
- Create: \`miniprogram/services/cloud.ts\`
- Test: \`tests/pages/create-wizard.test.ts\`

**Interfaces:**
- Consumes: \`ProductBrief\`, \`CandidateClaim\`.
- Produces: \`analyzeProduct({ fileIds: string[] }): Promise<{ claims: CandidateClaim[] }>\` and a validated brief in page state.

- [ ] **Step 1: Write failing wizard tests**

\`\`\`ts
expect(canAnalyze({ front: ['a'], side: ['b'], back: [], detail: [] })).toBe(false);
expect(normalizeClaims([{ label: '刷毛材质', evidence: 'needs_confirmation' }])[0].selected)
  .toBe(false);
\`\`\`

- [ ] **Step 2: Run the tests to verify failure**

Run: \`npm test -- tests/pages/create-wizard.test.ts\`

Expected: FAIL because wizard helpers do not exist.

- [ ] **Step 3: Implement the vertical wizard**

Render four labeled upload slots: 正面、侧面、背面、细节补充. Use \`wx.chooseMedia\` and CloudBase storage upload; disable analysis until the first three are uploaded. Render \`图片可见\` preselected checkboxes separately from unchecked \`待确认\` claims. Add delivered-price input, budget/premium picker, and optional \`这次想怎么卖？\` textarea. Keep the generate button disabled until \`validateGenerationBrief()\` succeeds.

- [ ] **Step 4: Run the tests to verify success**

Run: \`npm test -- tests/pages/create-wizard.test.ts\`

Expected: PASS.

- [ ] **Step 5: Commit**

\`\`\`bash
git add miniprogram/pages/create miniprogram/services/cloud.ts tests/pages/create-wizard.test.ts
git commit -m "feat: add product analysis wizard"
\`\`\`

### Task 4: Implement secure image analysis

**Files:**
- Create: \`cloudfunctions/shared/{ai,json,analysisPrompt}.ts\`
- Create: \`cloudfunctions/analyzeProduct/{index.ts,package.json}\`
- Test: \`tests/cloud/analysisPrompt.test.ts\`, \`tests/cloud/json.test.ts\`

**Interfaces:**
- Consumes ordered cloud file IDs.
- Produces \`{ claims: CandidateClaim[] }\` whose evidence is only \`visible\` or \`needs_confirmation\`.

- [ ] **Step 1: Write failing prompt/parser tests**

\`\`\`ts
expect(buildAnalysisPrompt(['front', 'side', 'back']))
  .toContain('不得从外观断定刷毛材质、软硬度、认证或功能');
expect(parseAnalysisJson('{"claims":[{"label":"刷头较窄","evidence":"visible"}]}'))
  .toEqual({ claims: [{ label: '刷头较窄', evidence: 'visible' }] });
\`\`\`

- [ ] **Step 2: Run the tests to verify failure**

Run: \`npm test -- tests/cloud/analysisPrompt.test.ts tests/cloud/json.test.ts\`

Expected: FAIL because the cloud modules do not exist.

- [ ] **Step 3: Implement the adapter and strict analysis response**

Read \`AI_BASE_URL\`, \`AI_API_KEY\`, and \`AI_MODEL\` only from cloud-function environment variables. \`completeJson(messages)\` is the only model-call API. Prompt the model to identify only visible appearance: brush head, bristle color/arrangement, handle shape/texture, and package appearance; mandate a separate confirmation-required list for material, softness, certification, specification, function, and price. Reject JSON with unknown evidence values; map confirmation-required claims to unselected checkboxes.

- [ ] **Step 4: Run the tests to verify success**

Run: \`npm test -- tests/cloud/analysisPrompt.test.ts tests/cloud/json.test.ts\`

Expected: PASS.

- [ ] **Step 5: Commit**

\`\`\`bash
git add cloudfunctions/shared cloudfunctions/analyzeProduct tests/cloud
git commit -m "feat: analyze product images by evidence level"
\`\`\`

### Task 5: Generate, guard, and repair eight scripts

**Files:**
- Create: \`cloudfunctions/shared/{scriptPrompt,compliance}.ts\`
- Create: \`cloudfunctions/generateScripts/{index.ts,package.json}\`
- Test: \`tests/cloud/scriptPrompt.test.ts\`, \`tests/cloud/compliance.test.ts\`

**Interfaces:**
- Consumes \`GenerateScriptsRequest\`.
- Produces \`{ scripts: ScriptVariant[] }\` containing the eight fixed angle IDs exactly once.

- [ ] **Step 1: Write failing prompt/compliance tests**

\`\`\`ts
expect(buildScriptPrompt(premiumValentineBrief)).toContain('送礼/自我犒赏');
expect(findComplianceViolations('明天截止，只剩200件')).toContain('unverified_scarcity');
expect(validateScriptSet(validEightScripts).ok).toBe(true);
expect(validateScriptSet(validEightScripts.slice(0, 7)).ok).toBe(false);
\`\`\`

- [ ] **Step 2: Run the tests to verify failure**

Run: \`npm test -- tests/cloud/scriptPrompt.test.ts tests/cloud/compliance.test.ts\`

Expected: FAIL because generation and guard modules do not exist.

- [ ] **Step 3: Implement the script prompt and guard**

The request includes only selected claims, delivered price, positioning, and creative direction. Require JSON with each fixed angle ID, hook, 2–3 shooting notes, 30–45 second Chinese script, and compliance note. Budget prompts emphasize actual price/value and details; premium prompts emphasize confirmed quality/experience plus fitting gift/self-reward context. Prohibit medical claims, absolutes, unsupported materials/functions, false comparison, \`明天截止\`, \`仅剩\`, \`限量\`, and invented urgency. Flag violations with \`findComplianceViolations()\`; make one repair call using the violation codes and return only a validated set, otherwise return a safe user-facing error.

- [ ] **Step 4: Run the tests to verify success**

Run: \`npm test -- tests/cloud/scriptPrompt.test.ts tests/cloud/compliance.test.ts\`

Expected: PASS.

- [ ] **Step 5: Commit**

\`\`\`bash
git add cloudfunctions/shared cloudfunctions/generateScripts tests/cloud
git commit -m "feat: generate eight compliant scripts"
\`\`\`

### Task 6: Add result cards, single-card regeneration, and local history

**Files:**
- Modify: \`miniprogram/pages/result/index.{ts,wxml,wxss,json}\`, \`miniprogram/pages/history/index.{ts,wxml,wxss,json}\`
- Create: \`miniprogram/services/history.ts\`
- Test: \`tests/domain/history.test.ts\`, \`tests/pages/result.test.ts\`

**Interfaces:**
- Consumes \`{ brief: ProductBrief; scripts: ScriptVariant[] }\`.
- Produces \`saveHistory(record)\`, \`listHistory()\`, \`removeHistory(id)\`, and \`regenerateOne(brief, angleId)\`.

- [ ] **Step 1: Write failing history/result tests**

\`\`\`ts
expect(toHistoryRecord(run).brief).not.toHaveProperty('imageFileIds');
await regenerateOne(run.brief, 'handle_comfort');
expect(mockGenerate).toHaveBeenCalledWith(expect.objectContaining({
  angleIds: ['handle_comfort'],
  confirmedClaims: run.brief.confirmedClaims,
  deliveredPrice: run.brief.deliveredPrice,
  positioning: run.brief.positioning,
}));
\`\`\`

- [ ] **Step 2: Run the tests to verify failure**

Run: \`npm test -- tests/domain/history.test.ts tests/pages/result.test.ts\`

Expected: FAIL because history mapping and actions do not exist.

- [ ] **Step 3: Implement results and private history**

Use versioned \`wx.setStorageSync('linjisheng.history.v1', records)\`. Omit all image file IDs from stored records. Each card shows angle, hook, shooting notes, script, compliance note, and copy/edit/regenerate controls. Copy uses \`wx.setClipboardData\`; edit modifies only the device-local card; regeneration requests only the matching \`angleId\` and retains the same confirmed brief. History displays timestamp, delivered price, positioning, creative direction, and a script preview, with immediate deletion.

- [ ] **Step 4: Run the tests to verify success**

Run: \`npm test -- tests/domain/history.test.ts tests/pages/result.test.ts\`

Expected: PASS.

- [ ] **Step 5: Commit**

\`\`\`bash
git add miniprogram/pages/result miniprogram/pages/history miniprogram/services/history.ts tests/domain/history.test.ts tests/pages/result.test.ts
git commit -m "feat: add private history and result controls"
\`\`\`

### Task 7: Verify the full private flow

**Files:**
- Create: \`tests/integration/full-flow.test.ts\`, \`docs/manual-qa.md\`
- Create: \`README.md\`

**Interfaces:**
- Consumes the completed client/cloud contracts.
- Produces a reproducible test run plus a WeChat Developer Tools checklist.

- [ ] **Step 1: Write the failing integration test**

\`\`\`ts
it('creates eight premium Valentine scripts without false scarcity', async () => {
  const result = await generateScripts({
    confirmedClaims: ['小刷头设计', '手柄防滑纹'],
    deliveredPrice: 39.9,
    positioning: 'premium',
    creativeDirection: '情人节情侣送礼，自然不油腻',
  });
  expect(result.scripts).toHaveLength(8);
  expect(result.scripts.every((s) => !s.script.includes('明天截止'))).toBe(true);
});
\`\`\`

- [ ] **Step 2: Run the test to verify failure**

Run: \`npm test -- tests/integration/full-flow.test.ts\`

Expected: FAIL until the end-to-end fixture is wired.

- [ ] **Step 3: Wire deterministic test fixtures and manual QA**

Use a deterministic AI adapter fixture for tests. In \`docs/manual-qa.md\`, require: missing/unclear image handling; deselecting a claim; mandatory price and positioning; blank and Valentine creative directions; eight unique angles; blocked false scarcity; copy/edit/regenerate; and local-history deletion. Document CloudBase environment variables without committing secrets.

- [ ] **Step 4: Run all verification**

Run: \`npm test\`

Expected: PASS.

In WeChat Developer Tools, upload three clear toothbrush photos; deselect a claim; enter price/positioning and \`情人节情侣送礼\`; generate eight cards; copy one; regenerate one; delete history; confirm no image persists in history.

- [ ] **Step 5: Commit**

\`\`\`bash
git add tests/integration docs/manual-qa.md README.md
git commit -m "test: verify Linjisheng end-to-end flow"
\`\`\`
