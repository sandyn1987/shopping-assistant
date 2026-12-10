import { isRecord, isSession } from "../../../src/core/appData";
import { createSession } from "../../../src/core/sessionManager";
import type { ShoppingSession } from "../../../src/core/types";

const dataVersion = 1;
export const storeId = "green";

export interface ShoppingData {
  version: typeof dataVersion;
  draftText: string;
  itemDraft: string;
  session: ShoppingSession;
}

export function newShoppingData(id: string): ShoppingData {
  return { version: dataVersion, draftText: "", itemDraft: "", session: createSession(storeId, id) };
}

export function isShoppingData(value: unknown): value is ShoppingData {
  if (!isRecord(value) || value.version !== dataVersion ||
    typeof value.draftText !== "string" || typeof value.itemDraft !== "string" ||
    !isSession(value.session) || value.session.storeId !== storeId) return false;
  return value.session.items.every((item) => item.completedStoreId === null || item.completedStoreId === storeId);
}
