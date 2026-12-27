# 林继生哦哦

牙刷类目电商口播文案生成工具：上传产品图片，核对可验证卖点，再生成最多 8 条差异化口播文案。

## 在线地址

- GitHub Pages：<https://85huangjiaying.github.io/linjisheng-oh/>
- GitHub 公开仓库：<https://github.com/85huangjiaying/linjisheng-oh>

## 当前线上架构

| 部分 | 服务 | 部署方式 |
| --- | --- | --- |
| 网页前端 | React、TypeScript、Vite | GitHub Pages，由 `.github/workflows/pages.yml` 自动构建发布 |
| 图片分析与文案 API | Node.js、Express、腾讯云 CloudBase HTTP 云函数 `linjisheng-api` | 通过 `cloudbaserc.json` 配置并单独部署 |
| 大模型 | 千问视觉模型与文本模型 | API Key 保存在 CloudBase 服务端环境变量中，不进入前端、GitHub 仓库或 Pages 工作流 |

GitHub Pages 构建时，工作流通过 `VITE_API_ORIGIN` 将网页指向 CloudBase HTTP API。当前线上前端和后端分开部署：网页改动由 GitHub Actions 发布；API 代码改动需要单独更新 CloudBase 云函数。

仓库还保留了 `apps/worker` 和 `wrangler.jsonc` 作为 Cloudflare Workers 的备用部署方案。它们**不是当前 GitHub Pages 工作流使用的线上 API**；如切换到 Worker，需要先配置 Worker 密钥与环境变量，再同步更新前端 API 地址和部署流程。

## 功能流程

1. 正面、侧面、背面任选至少一张产品图；包装正反面可选。
2. 分析刷头、刷毛、手柄等图片可见信息，并提取包装文字中可用于确认卖点的内容。
3. 过滤无法确认的产品事实，逐条确认、修改或移除后，按低价或品质定位生成最多 8 条口播。逐条复查，标注共用卖点和拍摄建议。换品复用仅保留定位和创意。

## 发布与更新

### 网页前端

向 `master` 分支推送提交后，GitHub Actions 会自动构建并发布 GitHub Pages。工作流文件：`.github/workflows/pages.yml`。

### CloudBase API 后端

后端代码更新后，在项目根目录构建并准备云函数，再使用 CloudBase CLI 更新函数代码：

```powershell
npm run prepare:cloudbase
npx --yes --package @cloudbase/cli tcb fn code update linjisheng-api --dir ./cloudfunctions/linjisheng-api --deployMode zip -e linjisheng-test-d4f7yq2t23153dbb
```

API Key、分析签名密钥等敏感值通过 CloudBase 环境变量管理。请勿将真实密钥写入仓库、前端配置或 GitHub Actions 日志。

## 本地开发

1. 安装 Node.js 20 或更新版本。
2. 将 `.env.example` 复制为 `.env`，只在本机填写所需环境变量。
3. 运行 `npm ci` 安装依赖。
4. 运行 `npm run dev` 启动本地网页和 API 服务。

项目包含 13 个测试文件、62 条自动化测试用例；使用 `npm test` 运行测试，使用 `npm run check` 执行 TypeScript 检查。

模型服务的实际费用取决于服务商账户额度和计费配置，请在对应控制台核实；本仓库不会启用自动充值。

## 卖点复核流程

任选 1–2 张产品图作基础分析，正侧背齐全时交叉核验。包装可选。分析结果有效期 10 分钟，仅使用已确认的卖点生成。价格留空时不报价。浏览器按北京时间记录每日 10 次生成请求和最近 10 批历史，不构成服务端费用上限。

## 创作与单条改写

可按需提供适用人群、痛点、使用场景、营销场景和真实活动名称、截止日期、剩余件数。服务端统一插入已填的金额和活动字段。默认部分报价，完整批次低价型 3 条，品质型 2 条，也可关闭或每条报价。

本机最近 10 批包含改写结果。首次生成后 30 天内可沿用签名确认记录扩写或换角度，单条改写计一次。过期活动须重新核对。旧记录没有确认依据，只能查看、复制和复用创作方向。

## 口播工作台

- 选择 1、3、5、8 条与 15、约 32、45 秒。时长按每秒约 4.2 字估算。活动和报价会预留字数，单条模式选择部分报价也会报价。
- 图片来源为视觉模型返回的已上传视角，支持点开原图复核。缺失视角时提示人工核对。策略推荐按用户选择与确认卖点匹配规则。参考稿只在本地拆出讲述结构，原文不提交。
- 生成后按事实词、首尾和相邻字对相似度筛选，只给未通过的角度一次重写机会，可能返回少于计划的结果。不能保证识别所有语义重复或虚构信息。
- 本机历史保存最近 10 批，含人工版本、收藏和手动填写的发布数据。点保存才会在 IndexedDB 另存原图，清空历史不会清空图片库。分镜按句估算，CSV 可用 Excel 打开。
- 浏览器每天 10 次生成。服务端 ORAL_DAILY_MODEL_LIMIT 默认每个常驻进程每天 100 次模型请求，按北京时间计算，含识图及重写。冷启动会清零，多个实例独立计数，不构成账户总费用上限。云函数不提供旧版共享历史接口。
