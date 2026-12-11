import { initialKeyword } from "./keywordMemory";
import type { KeywordMemories, ShoppingItem } from "./types";

export function createShoppingItem(name: string, id: string, order: number, memories: KeywordMemories = {}): ShoppingItem {
  return { id, name, searchKeyword: initialKeyword(name, memories), status: "pending", order, completedStoreId: null };
}

export function parseShoppingList(text: string, idPrefix: string, memories: KeywordMemories = {}): ShoppingItem[] {
  return text.split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((name, order) => createShoppingItem(name, `${idPrefix}:${order}`, order, memories));
}

export function formatShoppingList(items: readonly ShoppingItem[]): string {
  return items.map((item) => item.name).join("\n");
}
