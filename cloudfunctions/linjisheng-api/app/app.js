import express from "express";
import multer from "multer";
import { analyzeProduct, supplement, hasConflict } from "./analysis.js";
import { generateScripts, briefSchema, revisionSchema } from "./copy.js";
import { TextHistory } from "./history.js";
const acceptedMimeTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 8 * 1024 * 1024, files: 5 },
    fileFilter: (_request, file, done) => done(null, acceptedMimeTypes.has(file.mimetype))
});
export function createApp({ ark, sessions, history = new TextHistory(), apiPrefix = "/api", allowedOrigins = [], stripOptionalApiPrefix = false }) {
    const app = express();
    // Per warm process: cap model calls, including retries. No persistent storage.
    let day = "", calls = 0;
    const dailyLimit = Number(process.env.ORAL_DAILY_MODEL_LIMIT || 100);
    const limited = { async complete(prompt, images) {
            const current = new Date(Date.now() + 28800000).toISOString().slice(0, 10);
            if (current !== day) {
                day = current;
                calls = 0;
            }
            if (!Number.isSafeInteger(dailyLimit) || calls >= dailyLimit)
                throw new Error("今日服务调用次数已达上限，请明天再试");
            calls++;
            return ark.complete(prompt, images);
        } };
    const origins = new Set(allowedOrigins);
    app.use((req, res, next) => {
        if (stripOptionalApiPrefix && (req.url === "/api" || req.url.startsWith("/api/"))) {
            req.url = req.url.slice(4) || "/";
        }
        const origin = req.get("Origin");
        if (origin && origins.has(origin)) {
            res.setHeader("Access-Control-Allow-Origin", origin);
            res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
            res.setHeader("Access-Control-Allow-Headers", "Content-Type");
            res.setHeader("Access-Control-Max-Age", "600");
            res.vary("Origin");
            if (req.method === "OPTIONS")
                return res.sendStatus(204);
        }
        else if (req.method === "OPTIONS") {
            return res.sendStatus(403);
        }
        next();
    });
    app.use(express.json({ limit: "100kb" }));
    app.post(`${apiPrefix}/analyze`, upload.fields([{ name: "front", maxCount: 1 }, { name: "side", maxCount: 1 }, { name: "back", maxCount: 1 }, { name: "packagingFront", maxCount: 1 }, { name: "packagingBack", maxCount: 1 }]), async (req, res, next) => {
        try {
            const files = req.files;
            const views = toProductImages(files);
            const result = await analyzeProduct(views, limited);
            res.json({ analysisId: sessions.create(result.claims, result.excluded), ...result });
        }
        catch (error) {
            next(error);
        }
    });
    app.post(`${apiPrefix}/generate`, async (req, res, next) => {
        try {
            const { analysisId, price, positioning, creativeDirection } = req.body ?? {};
            if (typeof analysisId !== "string")
                throw new Error("请先分析产品图");
            if (positioning !== "low_price" && positioning !== "quality")
                throw new Error("请选择低价或品质定位");
            const all = sessions.read(analysisId);
            const { selected, extra = [], revision, brief = {} } = req.body;
            const task = revisionSchema.optional().safeParse(revision);
            const settings = briefSchema.safeParse(brief);
            if (!settings.success || !task.success)
                throw new Error("请选择有效的营销场景，检查活动日期和填写内容");
            if (sessions.reviewed(analysisId) !== !!task.data)
                throw new Error("请先分析产品图或从历史记录选择单条改写");
            if (!Array.isArray(extra) || extra.length > 64 || (!task.data && !Array.isArray(selected)))
                throw new Error("请选择已确认的卖点");
            const claims = task.data ? all : all.filter(c => selected.includes(c.id));
            const blocked = sessions.excluded(analysisId);
            if (!task.data)
                for (const value of extra)
                    claims.push(supplement(String(value), blocked));
            const excluded = [...blocked, ...all.filter(c => !claims.some(k => k.text === c.text)).map(c => c.text)];
            if (hasConflict(claims.map(c => c.text)))
                throw new Error("请选择一致的卖点，补充内容存在冲突");
            const scripts = await generateScripts({
                claims, excluded, brief: settings.data, revision: task.data,
                price: price == null || price === "" ? undefined : Number(price),
                positioning,
                creativeDirection: typeof creativeDirection === "string" ? creativeDirection.slice(0, 80) : undefined
            }, limited);
            res.json({ scripts, reviewId: task.data ? analysisId : sessions.create(claims, excluded, true) });
        }
        catch (error) {
            next(error);
        }
    });
    if (!stripOptionalApiPrefix) {
        app.get(`${apiPrefix}/history`, (_req, res) => res.json({ entries: history.list() }));
        app.post(`${apiPrefix}/history`, (req, res, next) => {
            try {
                const { price, positioning, creativeDirection, claims, scripts } = req.body ?? {};
                if (!Array.isArray(claims) || !Array.isArray(scripts) || (positioning !== "low_price" && positioning !== "quality"))
                    throw new Error("历史内容无效");
                res.status(201).json(history.save({ price: Number(price), positioning, creativeDirection: typeof creativeDirection === "string" ? creativeDirection : undefined, claims: claims.filter((x) => typeof x === "string"), scripts }));
            }
            catch (error) {
                next(error);
            }
        });
        app.delete(`${apiPrefix}/history/:id`, (req, res) => history.remove(req.params.id) ? res.status(204).end() : res.status(404).json({ message: "未找到这条历史" }));
    }
    app.use((error, _req, res, _next) => {
        const message = error instanceof Error ? error.message : "请求暂时无法完成，请稍后重试";
        if (error instanceof multer.MulterError) {
            res.status(400).json({ code: "INVALID_IMAGE", message: "每张图片需小于 8MB，请重新选择正面、侧面、背面图片" });
            return;
        }
        if (message.includes("调用次数已达上限"))
            return res.status(429).json({ message });
        const status = /正面、侧面、背面|图片格式|分析已失效|请先分析|请选择|到手价|没有可用于文案/.test(message) ? 400 : 502;
        const safeMessage = /\[\s*\{|ZodError|expected string|Too big/.test(message)
            ? "图片中有部分文字无法作为卖点识别，已停止本次生成；请换一张更清晰的产品或包装图片后重试。"
            : message;
        res.status(status).json({ code: status === 400 ? "INVALID_INPUT" : "ANALYSIS_FAILED", message: safeMessage });
    });
    return app;
}
function toProductImages(files) {
    const names = ["front", "side", "back"];
    if (!files || !names.some((name) => files[name]?.length === 1) || (files.packagingFront && files.packagingFront.length !== 1) || (files.packagingBack && files.packagingBack.length !== 1)) {
        throw new Error("请上传正面、侧面、背面中至少一张产品图");
    }
    const productImages = Object.fromEntries(names.filter(name => files[name]).map((name) => {
        const file = files[name][0];
        if (!acceptedMimeTypes.has(file.mimetype))
            throw new Error("图片格式仅支持 JPG、PNG、WebP");
        return [name, { buffer: file.buffer, mimetype: file.mimetype }];
    }));
    ["packagingFront", "packagingBack"].forEach((name) => {
        if (!files[name])
            return;
        const file = files[name][0];
        if (!acceptedMimeTypes.has(file.mimetype))
            throw new Error("图片格式仅支持 JPG、PNG、WebP");
        productImages[name] = { buffer: file.buffer, mimetype: file.mimetype };
    });
    return productImages;
}
