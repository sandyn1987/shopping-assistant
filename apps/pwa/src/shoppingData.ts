import { areKeywordMemories, isRecord, isSession } from "../../../src/core/appData";
import { rememberKeyword } from "../../../src/core/keywordMemory";
import { createSession } from "../../../src/core/sessionManager";
import type { KeywordMemories, ShoppingSession, StoreId } from "../../../src/core/types";
import { defaultStoreId, isSupportedStore } from "./stores";

const dataVersion = 2;

export interface ShoppingData {
  version: typeof dataVersion;
  draftText: string;
  itemDraft: string;
  session: ShoppingSession;
  keywordMemories: KeywordMemories;
}

export function newShoppingData(id: string, keywordMemories: KeywordMemories = {}, storeId: StoreId = defaultStoreId): ShoppingData {
  return { version: dataVersion, draftText: "", itemDraft: "", session: createSession(storeId, id), keywordMemories };
}

export function restoreShoppingData(value: unknown): ShoppingData | null {
  if (!isRecord(value)) return null;
  const { version, draftText, itemDraft, session, keywordMemories } = value;
  if (typeof draftText !== "string" || typeof itemDraft !== "string" ||
    !isSession(session) || !isSupportedStore(session.storeId) ||
    session.items.some((item) => item.completedStoreId !== null && !isSupportedStore(item.completedStoreId))) return null;
  if (version === 1) return { version: dataVersion, draftText, itemDraft, session, keywordMemories: {} };
  if (version !== dataVersion || !areKeywordMemories(keywordMemories)) return null;
  return { version: dataVersion, draftText, itemDraft, session, keywordMemories };
}

export function rememberEditedKeyword(data: ShoppingData, itemId: string, before: string, updatedAt: string): ShoppingData {
  const item = data.session.items.find((entry) => entry.id === itemId);
  if (!item || item.searchKeyword === before) return data;
  const keywordMemories = rememberKeyword(data.keywordMemories, item.name, item.searchKeyword, updatedAt);
  return keywordMemories === data.keywordMemories ? data : { ...data, keywordMemories };
}
