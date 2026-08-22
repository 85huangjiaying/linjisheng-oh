import { randomUUID } from "node:crypto";
import type { Script } from "./copy.js";

export type HistoryEntry = { id: string; createdAt: string; price: number; positioning: "low_price" | "quality"; creativeDirection?: string; claims: string[]; scripts: Script[] };
export class TextHistory {
  private entries: HistoryEntry[] = [];
  save(input: Omit<HistoryEntry, "id" | "createdAt">): HistoryEntry {
    const entry: HistoryEntry = { id: randomUUID(), createdAt: new Date().toISOString(), price: input.price, positioning: input.positioning, creativeDirection: input.creativeDirection, claims: [...input.claims], scripts: input.scripts.map(s => ({ id:s.id, angle:s.angle, durationSeconds:s.durationSeconds, text:s.text })) };
    this.entries.unshift(entry); return structuredClone(entry);
  }
  list(){ return structuredClone(this.entries); }
  remove(id:string){ const before=this.entries.length; this.entries=this.entries.filter(x=>x.id!==id); return before!==this.entries.length; }
}
