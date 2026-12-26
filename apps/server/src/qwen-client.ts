import type { ArkClient, UploadedImage } from "./types.js";

type QwenOptions = {
  apiKey: string;
  baseUrl: string;
  visionModel: string;
  textModel: string;
  enabled?: boolean;
};

function toImagePart(image: UploadedImage) {
  return {
    type: "image_url",
    image_url: { url: `data:${image.mimetype};base64,${image.buffer.toString("base64")}` }
  };
}

export function createQwenClient(options: QwenOptions, fetcher: typeof fetch = fetch): ArkClient {
  return {
    async complete(prompt: string, images: UploadedImage[] = []) {
      if (options.enabled === false) {
        throw new Error("安全模式已关闭千问实时调用；本次未发送图片或文字，也不会产生模型费用。");
      }
      const content = [{ type: "text", text: prompt }, ...images.map(toImagePart)];
      let response: Response;
      try {
        response = await fetcher(`${options.baseUrl.replace(/\/$/, "")}/chat/completions`, {
          signal: AbortSignal.timeout(23000),
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${options.apiKey}` },
          body: JSON.stringify({
            model: images.length ? options.visionModel : options.textModel,
            messages: [{ role: "user", content }],
            temperature: 0.6
          })
        });
      } catch {
        throw new Error("千问网络暂不可用；本次已停止，请检查网络后重试。");
      }
      if (!response.ok) {
        if ([401, 403, 404, 429].includes(response.status)) {
          throw new Error("千问免费额度、权限或模型暂不可用；本次已停止，请检查百炼控制台。");
        }
        throw new Error("千问服务暂时不可用；本次已停止，请稍后重试。");
      }
      const data = await response.json() as { choices?: Array<{ message?: { content?: string } }> };
      const answer = data.choices?.[0]?.message?.content;
      if (!answer) throw new Error("千问没有返回可用结果；本次已停止，请重试。");
      return answer.replace(/^```json\s*|\s*```$/g, "");
    }
  };
}
