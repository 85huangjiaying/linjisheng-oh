export type ViewName = "front" | "side" | "back";

export type UploadedImage = {
  buffer: Buffer;
  mimetype: "image/jpeg" | "image/png" | "image/webp";
};

export type ThreeViews = Record<ViewName, UploadedImage>;

export type VisibleCategory = "shape" | "color" | "layout" | "surface";

export type VisibleClaim = {
  id: string;
  text: string;
  category: VisibleCategory;
  source: "image_visible";
};

export type AnalyzeResponse = {
  analysisId: string;
  claims: VisibleClaim[];
  retakeHints: string[];
};

export type ArkClient = {
  complete(prompt: string, images?: UploadedImage[]): Promise<string>;
};
