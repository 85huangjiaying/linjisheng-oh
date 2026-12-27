export type ViewName = "front" | "side" | "back";
export type UploadedImage = {
    buffer: Buffer;
    mimetype: "image/jpeg" | "image/png" | "image/webp";
};
export type ThreeViews = Record<ViewName, UploadedImage>;
export type ProductImages = Partial<ThreeViews> & {
    packagingFront?: UploadedImage;
    packagingBack?: UploadedImage;
};
export type VisibleCategory = "shape" | "color" | "layout" | "surface" | "feature";
export type VisibleClaim = {
    views?: string[];
    id: string;
    text: string;
    category: VisibleCategory;
    source: "image_visible" | "image_text" | "manual";
};
export type AnalyzeResponse = {
    analysisId: string;
    claims: VisibleClaim[];
    retakeHints: string[];
};
export type ArkClient = {
    complete(prompt: string, images?: UploadedImage[]): Promise<string>;
};
