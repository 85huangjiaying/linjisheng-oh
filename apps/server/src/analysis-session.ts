import { createHmac, randomBytes } from "node:crypto";
import type { VisibleClaim } from "./types.js";

type StoredAnalysis = { claims: VisibleClaim[]; expiresAt: number };

export class AnalysisSessionStore {
  private readonly entries = new Map<string, StoredAnalysis>();

  constructor(
    private readonly secret: string,
    private readonly now: () => number = Date.now,
    private readonly ttlMs = 10 * 60 * 1000
  ) {}

  create(claims: VisibleClaim[]): string {
    const nonce = randomBytes(18).toString("base64url");
    const expiresAt = this.now() + this.ttlMs;
    const signature = createHmac("sha256", this.secret)
      .update(`${nonce}.${expiresAt}`)
      .digest("base64url");
    const id = Buffer.from(`${nonce}.${expiresAt}.${signature}`).toString("base64url");
    this.entries.set(id, { claims: structuredClone(claims), expiresAt });
    return id;
  }

  read(id: string): VisibleClaim[] {
    const entry = this.entries.get(id);
    if (!entry || this.now() > entry.expiresAt || !this.hasValidSignature(id, entry.expiresAt)) {
      this.entries.delete(id);
      throw new Error("分析已失效，请重新上传三张产品图");
    }
    return structuredClone(entry.claims);
  }

  private hasValidSignature(id: string, expiresAt: number): boolean {
    let decoded: string;
    try {
      decoded = Buffer.from(id, "base64url").toString("utf8");
    } catch {
      return false;
    }
    const [nonce, expires, signature, extra] = decoded.split(".");
    if (!nonce || !expires || !signature || extra || expires !== String(expiresAt)) return false;
    const expected = createHmac("sha256", this.secret).update(`${nonce}.${expires}`).digest("base64url");
    return signature === expected;
  }
}
