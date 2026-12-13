const MAX_SIDE = 1600;

export function resizeDimensions(width: number, height: number, maxSide = MAX_SIDE) {
  const longest = Math.max(width, height);
  if (longest <= maxSide) return { width, height };
  const ratio = maxSide / longest;
  return { width: Math.round(width * ratio), height: Math.round(height * ratio) };
}

export async function optimizeImageForUpload(file: File): Promise<File> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    const objectUrl = URL.createObjectURL(file);
    image.onload = () => {
      const { width, height } = resizeDimensions(image.naturalWidth, image.naturalHeight);
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      canvas.getContext("2d")?.drawImage(image, 0, 0, width, height);
      URL.revokeObjectURL(objectUrl);
      canvas.toBlob((blob) => {
        if (!blob) {
          reject(new Error("图片压缩失败，请重新选择清晰的 JPG、PNG 或 WebP 图片。"));
          return;
        }
        const name = file.name.replace(/\.[^.]+$/, "") || "product-image";
        resolve(new File([blob], `${name}.jpg`, { type: "image/jpeg" }));
      }, "image/jpeg", 0.82);
    };
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("图片无法读取，请重新选择 JPG、PNG 或 WebP 格式的产品图片。"));
    };
    image.src = objectUrl;
  });
}
