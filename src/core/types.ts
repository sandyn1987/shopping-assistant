export type StoreId = string;

export type ItemStatus = "pending" | "completed" | "skipped";

export interface ShoppingItem {
  id: string;
  name: string;
  searchKeyword: string;
  status: ItemStatus;
  order: number;
  completedStoreId: StoreId | null;
}

export interface ShoppingSession {
  id: string;
  storeId: StoreId;
  items: ShoppingItem[];
  activeItemId: string | null;
  phase: "prepare" | "shopping" | "finished";
  createdAt: string;
  updatedAt: string;
}

export interface KeywordMemory {
  normalizedName: string;
  searchKeyword: string;
  updatedAt: string;
}

export type KeywordMemories = Record<string, KeywordMemory>;

export const APP_DATA_SCHEMA_VERSION = 1;

export interface AppData {
  schemaVersion: typeof APP_DATA_SCHEMA_VERSION;
  draftText: string;
  itemDraft: string;
  session: ShoppingSession | null;
  keywordMemories: KeywordMemories;
}
