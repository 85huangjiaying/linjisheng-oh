import type { VisibleClaim } from "./types.js";
export declare class AnalysisSessionStore {
    private readonly secret;
    private readonly now;
    private readonly ttlMs;
    constructor(secret: string, now?: () => number, ttlMs?: number);
    private sign;
    create(claims: VisibleClaim[], excluded?: string[], reviewed?: boolean): string;
    private decode;
    reviewed(id: string): boolean;
    read(id: string): VisibleClaim[];
    excluded(id: string): string[];
}
