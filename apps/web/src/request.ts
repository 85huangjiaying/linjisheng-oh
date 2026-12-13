export function postJson<T>(url: string, body: Document | XMLHttpRequestBodyInit, contentType?: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("POST", url, true);
    request.timeout = 60_000;
    if (contentType) request.setRequestHeader("Content-Type", contentType);

    request.onload = () => {
      let data: unknown;
      try {
        data = JSON.parse(request.responseText);
      } catch {
        reject(new Error("生成服务返回内容异常，请稍后重试。"));
        return;
      }
      if (request.status >= 200 && request.status < 300) {
        resolve(data as T);
        return;
      }
      const message = typeof data === "object" && data !== null && "message" in data && typeof data.message === "string"
        ? data.message
        : "生成服务暂时不可用，请稍后重试。";
      reject(new Error(message));
    };

    request.onerror = request.ontimeout = () => reject(new Error("手机微信暂时无法连接生成服务，请重新打开网页后再试。"));
    request.send(body);
  });
}
