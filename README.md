# 林继生哦哦

牙刷类目电商口播文案生成工具：上传产品图片，核对可验证卖点，再生成 8 条差异化口播文案。

## 在线地址

GitHub Pages: https://85huangjiaying.github.io/linjisheng-oh/

静态页面部署在 GitHub Pages；图片分析与文案生成由 Cloudflare Worker 接口处理。模型 API Key 只保存在 Worker 环境变量中，不写入前端、仓库或工作流。

## 后续更新

向 `master` 分支推送提交后，GitHub Actions 会自动构建并发布网页。前端代码修改会更新 Pages 链接；后端 Worker 代码如有改动，还需要单独部署 Worker。

## 本地开发

1. 安装 Node.js 20 或更新版本。
2. 将 `.env.example` 复制为 `.env`，仅在本机填写 API Key 和签名密钥。
3. 运行 `npm ci`，然后运行 `npm run dev`。
4. 在浏览器打开终端显示的本机地址。

仓库不包含 `.env`、真实 API Key 或本机临时文件。使用模型 API 是否产生费用取决于云端账户的额度和计费设置；请在服务控制台查看实际状态。
