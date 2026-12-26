import type { ArkClient, ProductImages, VisibleClaim } from "./types.js";
export declare function analyzeProduct(views: ProductImages, ark: ArkClient): Promise<ReturnType<typeof verify>>;
declare function verify(raw: any, views: ProductImages): {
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
