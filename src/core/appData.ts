import { APP_DATA_SCHEMA_VERSION } from "./types";
import type { AppData, KeywordMemories, ShoppingItem, ShoppingSession } from "./types";

export function emptyAppData(): AppData {
  return { schemaVersion: APP_DATA_SCHEMA_VERSION, draftText: "", itemDraft: "", session: null, keywordMemories: {} };
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isItem(value: unknown): value is ShoppingItem {
  if (!isRecord(value)) return false;
  const { id, name, searchKeyword, status, order, completedStoreId } = value;
  return typeof id === "string" && id.length > 0 && typeof name === "string" && name.trim() !== "" &&
    typeof searchKeyword === "string" && Number.isInteger(order) &&
    (status === "completed" ? typeof completedStoreId === "string" && completedStoreId.length > 0 :
      (status === "pending" || status === "skipped") && completedStoreId === null);
}

export function isSession(value: unknown): value is ShoppingSession {
  if (!isRecord(value)) return false;
  const { id, storeId, items, activeItemId, phase, createdAt, updatedAt } = value;
  if (typeof id !== "string" || !id || typeof storeId !== "string" || !storeId ||
    typeof createdAt !== "string" || typeof updatedAt !== "string" || !Array.isArray(items) || !items.every(isItem)) return false;

  if (items.some((item, index) => item.order !== index) || new Set(items.map((item) => item.id)).size !== items.length) return false;

  switch (phase) {
    case "prepare": return activeItemId === null;
    case "shopping": return typeof activeItemId === "string" && items.some((item) => item.id === activeItemId);
    case "finished": return activeItemId === null && items.length > 0 && !items.some((item) => item.status === "pending");
    default: return false;
  }
}

export function areKeywordMemories(value: unknown): value is KeywordMemories {
  return isRecord(value) && Object.entries(value).every(([name, entry]) =>
    isRecord(entry) && name !== "" && entry.normalizedName === name &&
    typeof entry.searchKeyword === "string" && entry.searchKeyword.trim() !== "" && typeof entry.updatedAt === "string");
}

export function isAppData(value: unknown): value is AppData {
  return isRecord(value) && value.schemaVersion === APP_DATA_SCHEMA_VERSION &&
    typeof value.draftText === "string" && typeof value.itemDraft === "string" &&
    (value.session === null || isSession(value.session)) && areKeywordMemories(value.keywordMemories);
}
