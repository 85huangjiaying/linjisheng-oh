import { z } from "zod";
import type { ArkClient, VisibleClaim } from "./types.js";
export type Script = {
    id: string;
    angle: string;
    durationSeconds: number;
    text: string;
};
export type GenerateInput = {
    claims: VisibleClaim[];
    brief?: z.infer<typeof briefSchema>;
    revision?: z.infer<typeof revisionSchema>;
    price?: number;
    excluded?: string[];
    positioning: "low_price" | "quality";
    creativeDirection?: string;
};
export declare const briefSchema: z.ZodObject<{
    audience: z.ZodDefault<z.ZodString>;
    pain: z.ZodDefault<z.ZodString>;
    usage: z.ZodDefault<z.ZodString>;
    scene: z.ZodDefault<z.ZodEnum<{
        "": "";
        日常种草: "日常种草";
        换新提醒: "换新提醒";
        礼赠场景: "礼赠场景";
        短视频带货: "短视频带货";
    }>>;
    activity: z.ZodDefault<z.ZodString>;
    deadline: z.ZodDefault<z.ZodString>;
    stock: z.ZodDefault<z.ZodString>;
    pricing: z.ZodDefault<z.ZodEnum<{
        some: "some";
        none: "none";
        all: "all";
    }>>;
}, z.core.$strip>;
export declare const revisionSchema: z.ZodObject<{
    kind: z.ZodEnum<{
        expand: "expand";
        angle: "angle";
    }>;
    original: z.ZodString;
    angle: z.ZodString;
    index: z.ZodNumber;
}, z.core.$strip>;
export declare function generateScripts(input: GenerateInput, ark: ArkClient): Promise<Script[]>;
