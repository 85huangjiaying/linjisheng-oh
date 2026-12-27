import type { ArkClient, ProductImages, VisibleClaim } from "./types.js";
export declare function analyzeProduct(views: ProductImages, ark: ArkClient): Promise<ReturnType<typeof verify>>;
declare function parseExtraction(raw: unknown): {
    claims: {
        text: string;
        category: string;
        views: string[];
        source: "image_visible" | "image_text" | "needs_confirmation";
    }[];
    retakeHints: string[];
};
declare function verify(parsed: ReturnType<typeof parseExtraction>, views: ProductImages): {
    claims: VisibleClaim[];
    fields: {
        product: string;
        head: VisibleClaim[];
        bristles: VisibleClaim[];
        handle: VisibleClaim[];
        packaging: VisibleClaim[];
    };
    pending: string[];
    excluded: string[];
    retakeHints: string[];
};
export declare function hasConflict(values: string[]): boolean;
export declare function supplement(text: string, blocked: string[]): VisibleClaim;
export {};
