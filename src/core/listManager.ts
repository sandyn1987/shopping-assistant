import { createShoppingItem } from "./listParser";
import type { KeywordMemories, ShoppingItem } from "./types";

function reorder(items: ShoppingItem[]): ShoppingItem[] {
  return items.map((item, order) => item.order === order ? item : { ...item, order });
}

export function addItem(items: ShoppingItem[], input: string, id: string, memories: KeywordMemories = {}): ShoppingItem[] {
  const name = input.trim();
  return name ? [...items, createShoppingItem(name, id, items.length, memories)] : items;
}

export function removeItem(items: ShoppingItem[], id: string): ShoppingItem[] {
  return items.some((item) => item.id === id)
    ? reorder(items.filter((item) => item.id !== id))
    : items;
}

export function moveItem(items: ShoppingItem[], id: string, direction: -1 | 1): ShoppingItem[] {
  const index = items.findIndex((item) => item.id === id);
  const destination = index + direction;
  if (index < 0 || destination < 0 || destination >= items.length) return items;

  const moved = [...items];
  [moved[index], moved[destination]] = [moved[destination], moved[index]];
  return reorder(moved);
}

export function editKeyword(items: ShoppingItem[], id: string, searchKeyword: string): ShoppingItem[] {
  const index = items.findIndex((item) => item.id === id);
  if (index < 0 || items[index].searchKeyword === searchKeyword) return items;

  const edited = [...items];
  edited[index] = { ...edited[index], searchKeyword };
  return edited;
}

export function canStartShopping(items: ShoppingItem[]): boolean {
  return items.length > 0 && items.every((item) => item.searchKeyword.trim() !== "");
}
