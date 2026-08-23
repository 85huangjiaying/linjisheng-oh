import type { ArkClient, UploadedImage } from "./types.js";

type ArkOptions = { apiKey: string; baseUrl: string; visionModel: string; textModel: string };

export function createArkClient(options: ArkOptions, fetcher: typeof fetch = fetch): ArkClient {
  return {
    async complete(prompt: string, images: UploadedImage[] = []) {
      const content: unknown[] = [{ type: "text", text: prompt }];
      for (const image of images) {
        content.push({ type: "image_url", image_url: { url: `data:${image.mimetype};base64,${image.buffer.toString("base64")}` } });
      }
      const response = await fetcher(`${options.baseUrl.replace(/\/$/, "")}/chat/completions`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${options.apiKey}` },
        body: JSON.stringify({ model: images.length ? options.visionModel : options.textModel, messages: [{ role: "user", content }], temperature: 0.6 })
      });
      if (!response.ok) throw new Error("豆包服务暂时不可用，请检查余额、模型权限或网络后重试");
      const data = await response.json() as { choices?: Array<{ message?: { content?: string } }> };
      const answer = data.choices?.[0]?.message?.content;
      if (!answer) throw new Error("豆包没有返回可用结果，请重试");
      return answer.replace(/^```json\s*|\s*```$/g, "");
    }
  };
}
