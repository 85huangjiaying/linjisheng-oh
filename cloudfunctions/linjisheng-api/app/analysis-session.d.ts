import type { VisibleClaim } from "./types.js";
export declare class AnalysisSessionStore {
    private readonly secret;
    private readonly now;
    private readonly ttlMs;
    private readonly entries;
    constructor(secret: string, now?: () => number, ttlMs?: number);
    create(claims: VisibleClaim[]): string;
    read(id: string): VisibleClaim[];
    private hasValidSignature;
}
