import type { Script } from "./copy.js";
export type HistoryEntry = {
    id: string;
    createdAt: string;
    price: number;
    positioning: "low_price" | "quality";
    creativeDirection?: string;
    claims: string[];
    scripts: Script[];
};
export declare class TextHistory {
    private entries;
    save(input: Omit<HistoryEntry, "id" | "createdAt">): HistoryEntry;
    list(): HistoryEntry[];
    remove(id: string): boolean;
}
