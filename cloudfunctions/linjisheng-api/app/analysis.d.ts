import type { ArkClient, ProductImages, VisibleClaim } from "./types.js";
export declare function analyzeProduct(views: ProductImages, ark: ArkClient): Promise<{
    claims: VisibleClaim[];
    retakeHints: string[];
}>;
