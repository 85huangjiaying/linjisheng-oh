import type { ArkClient, VisibleClaim } from "./types.js";
export type Script = {
    id: string;
    angle: string;
    durationSeconds: number;
    text: string;
};
export type GenerateInput = {
    claims: VisibleClaim[];
    price: number;
    positioning: "low_price" | "quality";
    creativeDirection?: string;
};
export declare function generateScripts(input: GenerateInput, ark: ArkClient): Promise<Script[]>;
