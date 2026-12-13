import { analyzeProduct } from "../../server/src/analysis.js";
import { AnalysisSessionStore } from "../../server/src/analysis-session.js";
import { generateScripts } from "../../server/src/copy.js";
import { createQwenClient } from "../../server/src/qwen-client.js";
import type { ProductImages, UploadedImage, ViewName } from "../../server/src/types.js";

export interface Env {
  ASSETS: Fetcher;
  QWEN_API_KEY: string;
  ANALYSIS_SIGNING_SECRET: string;
  QWEN_BASE_URL?: string;
  QWEN_VISION_MODEL?: string;
  QWEN_TEXT_MODEL?: string;
  QWEN_ENABLE_LIVE_CALLS?: string;
  PUBLIC_SITE_ORIGIN?: string;
}

let sessionSecret = "";
let sessions: AnalysisSessionStore | undefined;

function getSessions(env: Env) {
  if (!sessions || sessionSecret !== env.ANALYSIS_SIGNING_SECRET) {
    sessionSecret = env.ANALYSIS_SIGNING_SECRET;
    sessions = new AnalysisSessionStore(sessionSecret);
  }
  return sessions;
}

function getArk(env: Env) {
  return createQwenClient({
    apiKey: env.QWEN_API_KEY,
    baseUrl: env.QWEN_BASE_URL ?? "https://dashscope.aliyuncs.com/compatible-mode/v1",
    visionModel: env.QWEN_VISION_MODEL ?? "qwen3-vl-30b-a3b-instruct",
    textModel: env.QWEN_TEXT_MODEL ?? "qwen-plus",
    enabled: env.QWEN_ENABLE_LIVE_CALLS === "true"
  });
}

function json(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

function withCors(response: Response, origin: string | null, allowedOrigin?: string): Response {
  if (!origin || !allowedOrigin || origin !== allowedOrigin) return response;
  const headers = new Headers(response.headers);
  headers.set("Access-Control-Allow-Origin", origin);
  headers.set("Access-Control-Allow-Methods", "POST, OPTIONS");
  headers.set("Access-Control-Allow-Headers", "Content-Type");
  headers.set("Access-Control-Max-Age", "86400");
  headers.append("Vary", "Origin");
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

function errorResponse(error: unknown) {
  const message = error instanceof Error ? error.message : "请求暂时无法完成，请稍后重试";
  const status = /正面、侧面、背面|图片格式|分析已失效|请先分析|请选择|到手价|没有可用于文案/.test(message) ? 400 : 502;
  return json({ code: status === 400 ? "INVALID_INPUT" : "ANALYSIS_FAILED", message }, status);
}

async function toImage(file: FormDataEntryValue | null): Promise<UploadedImage | undefined> {
  if (!(file instanceof File)) return undefined;
  if (!(["image/jpeg", "image/png", "image/webp"] as const).includes(file.type as UploadedImage["mimetype"])) {
    throw new Error("图片格式仅支持 JPG、PNG、WebP");
  }
  if (file.size > 8 * 1024 * 1024) throw new Error("每张图片需小于 8MB，请重新选择图片");
  return { buffer: Buffer.from(await file.arrayBuffer()), mimetype: file.type as UploadedImage["mimetype"] };
}

async function productImages(form: FormData): Promise<ProductImages> {
  const names: ViewName[] = ["front", "side", "back"];
  const required = await Promise.all(names.map((name) => toImage(form.get(name))));
  if (required.some((image) => !image)) throw new Error("请上传正面、侧面、背面各一张产品图");
  const views = Object.fromEntries(names.map((name, index) => [name, required[index]!])) as ProductImages;
  const packagingFront = await toImage(form.get("packagingFront"));
  const packagingBack = await toImage(form.get("packagingBack"));
  if (packagingFront) views.packagingFront = packagingFront;
  if (packagingBack) views.packagingBack = packagingBack;
  return views;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin");
    try {
      if (request.method === "OPTIONS" && url.pathname.startsWith("/api/")) {
        if (!origin || origin !== env.PUBLIC_SITE_ORIGIN) return new Response(null, { status: 403 });
        return withCors(new Response(null, { status: 204 }), origin, env.PUBLIC_SITE_ORIGIN);
      }
      if (url.pathname === "/api/analyze" && request.method === "POST") {
        const result = await analyzeProduct(await productImages(await request.formData()), getArk(env));
        return withCors(json({ analysisId: getSessions(env).create(result.claims), ...result }), origin, env.PUBLIC_SITE_ORIGIN);
      }
      if (url.pathname === "/api/generate" && request.method === "POST") {
        const body = await request.json() as { analysisId?: string; price?: number; positioning?: "low_price" | "quality"; creativeDirection?: string };
        if (typeof body.analysisId !== "string") throw new Error("请先分析三张产品图");
        if (body.positioning !== "low_price" && body.positioning !== "quality") throw new Error("请选择低价或品质定位");
        const scripts = await generateScripts({
          claims: getSessions(env).read(body.analysisId),
          price: Number(body.price),
          positioning: body.positioning,
          creativeDirection: typeof body.creativeDirection === "string" ? body.creativeDirection.slice(0, 80) : undefined
        }, getArk(env));
        return withCors(json({ scripts }), origin, env.PUBLIC_SITE_ORIGIN);
      }
    } catch (error) {
      return withCors(errorResponse(error), origin, env.PUBLIC_SITE_ORIGIN);
    }
    return withCors(await env.ASSETS.fetch(request), origin, env.PUBLIC_SITE_ORIGIN);
  }
} satisfies ExportedHandler<Env>;
