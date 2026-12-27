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
    count: z.ZodDefault<z.ZodUnion<readonly [z.ZodLiteral<1>, z.ZodLiteral<3>, z.ZodLiteral<5>, z.ZodLiteral<8>]>>;
    seconds: z.ZodDefault<z.ZodUnion<readonly [z.ZodLiteral<15>, z.ZodLiteral<32>, z.ZodLiteral<45>]>>;
    angles: z.ZodDefault<z.ZodArray<z.ZodEnum<{
        细节特写: "细节特写";
        提问开场: "提问开场";
        挑选思路: "挑选思路";
        观察顺序: "观察顺序";
        偏好切入: "偏好切入";
        设计解读: "设计解读";
        反差开场: "反差开场";
        简短推荐: "简短推荐";
    }>>>;
    structure: z.ZodDefault<z.ZodArray<z.ZodEnum<{
        提问: "提问";
        场景: "场景";
        行动建议: "行动建议";
        价格切入: "价格切入";
        细节展示: "细节展示";
        反差: "反差";
        口语开场: "口语开场";
    }>>>;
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
