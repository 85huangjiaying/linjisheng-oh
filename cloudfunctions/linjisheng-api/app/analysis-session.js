import { createHmac, timingSafeEqual } from "node:crypto";
export class AnalysisSessionStore {
    secret;
    now;
    ttlMs;
    constructor(secret, now = Date.now, ttlMs = 10 * 60 * 1000) {
        this.secret = secret;
        this.now = now;
        this.ttlMs = ttlMs;
    }
    sign(body) { return createHmac("sha256", this.secret).update("analysis.v2." + body).digest(); }
    create(claims, excluded = [], reviewed = false) {
        const body = Buffer.from(JSON.stringify({ claims, excluded, reviewed, expiresAt: this.now() + (reviewed ? 30 * 86400000 : this.ttlMs) })).toString("base64url");
        return body + "." + this.sign(body).toString("base64url");
    }
    decode(id) {
        const [body, sig, ...rest] = id.split(".");
        if (body && sig && !rest.length) {
            const mac = this.sign(body);
            const candidate = Buffer.from(sig, "base64url");
            if (mac.length === candidate.length && timingSafeEqual(mac, candidate) && candidate.toString("base64url") === sig) {
                const entry = JSON.parse(Buffer.from(body, "base64url").toString());
                if (entry.expiresAt > this.now())
                    return entry;
            }
        }
        throw new Error("分析已失效，请重新分析产品图");
    }
    reviewed(id) { return this.decode(id).reviewed === true; }
    read(id) { return this.decode(id).claims; }
    excluded(id) { return this.decode(id).excluded; }
}
