import { randomUUID } from "node:crypto";
export class TextHistory {
    entries = [];
    save(input) {
        const entry = { id: randomUUID(), createdAt: new Date().toISOString(), price: input.price, positioning: input.positioning, creativeDirection: input.creativeDirection, claims: [...input.claims], scripts: input.scripts.map(s => ({ id: s.id, angle: s.angle, durationSeconds: s.durationSeconds, text: s.text })) };
        this.entries.unshift(entry);
        return structuredClone(entry);
    }
    list() { return structuredClone(this.entries); }
    remove(id) { const before = this.entries.length; this.entries = this.entries.filter(x => x.id !== id); return before !== this.entries.length; }
}
