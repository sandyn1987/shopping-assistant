import { canStartShopping, removeItem } from "./listManager";
import type { ItemStatus, ShoppingItem, ShoppingSession, StoreId } from "./types";

type SessionChanges = Partial<Pick<ShoppingSession, "items" | "activeItemId" | "phase" | "storeId">>;

export function createSession(storeId: StoreId, id: string, items: ShoppingItem[] = []): ShoppingSession {
  const now = new Date().toISOString();
  return { id, storeId, items, activeItemId: null, phase: "prepare", createdAt: now, updatedAt: now };
}

function updateSession(session: ShoppingSession, changes: SessionChanges): ShoppingSession {
  return { ...session, ...changes, updatedAt: new Date().toISOString() };
}

export function switchStore(session: ShoppingSession, storeId: StoreId, supportedStores: readonly StoreId[]): ShoppingSession {
  if (session.storeId === storeId || !supportedStores.includes(storeId)) return session;
  return updateSession(session, { storeId });
}

export function getActiveItem(session: ShoppingSession): ShoppingItem | undefined {
  return session.items.find((item) => item.id === session.activeItemId);
}

export function getPreviousItem(session: ShoppingSession): ShoppingItem | undefined {
  const index = session.items.findIndex((item) => item.id === session.activeItemId);
  return session.items[index - 1];
}

function advanceSession(session: ShoppingSession, items: ShoppingItem[], startIndex: number): ShoppingSession {
  const isPending = (item: ShoppingItem): boolean => item.status === "pending";
  const next = items.slice(startIndex).find(isPending) ?? items.slice(0, startIndex).find(isPending);
  return updateSession(session, {
    items,
    activeItemId: next?.id ?? null,
    phase: next ? "shopping" : "finished",
  });
}

export function startShopping(session: ShoppingSession): ShoppingSession {
  return canStartShopping(session.items) ? advanceSession(session, session.items, 0) : session;
}

export function prepareList(session: ShoppingSession): ShoppingSession {
  return updateSession(session, { phase: "prepare", activeItemId: null });
}

export function showResults(session: ShoppingSession): ShoppingSession {
  if (session.phase !== "shopping" || session.items.some((item) => item.status === "pending")) return session;
  return updateSession(session, { phase: "finished", activeItemId: null });
}

export function updateItems(session: ShoppingSession, items: ShoppingItem[]): ShoppingSession {
  return items === session.items ? session : updateSession(session, { items });
}

export function deleteItem(session: ShoppingSession, id: string): ShoppingSession {
  const items = removeItem(session.items, id);
  if (items === session.items) return session;
  if (items.length === 0) {
    return updateSession(session, { items, activeItemId: null, phase: "prepare" });
  }
  if (id === session.activeItemId) {
    const deletedIndex = session.items.findIndex((item) => item.id === id);
    return advanceSession(session, items, deletedIndex);
  }
  return updateItems(session, items);
}

export function selectItem(session: ShoppingSession, id: string): ShoppingSession {
  if (session.phase === "prepare" || !session.items.some((item) => item.id === id)) return session;
  return updateSession(session, { activeItemId: id, phase: "shopping" });
}

function changeStatus(items: ShoppingItem[], id: string, status: ItemStatus, storeId: StoreId): ShoppingItem[] {
  return items.map((item) => item.id === id
    ? { ...item, status, completedStoreId: status === "completed" ? storeId : null }
    : item);
}

export function markActiveItem(session: ShoppingSession, status: "completed" | "skipped"): ShoppingSession {
  const active = getActiveItem(session);
  if (session.phase !== "shopping" || !active) return session;

  const items = active.status === status ? session.items : changeStatus(session.items, active.id, status, session.storeId);
  return advanceSession(session, items, active.order + 1);
}

export function reopenItem(session: ShoppingSession, id: string): ShoppingSession {
  const item = session.items.find((entry) => entry.id === id);
  if (!item || item.status === "pending") return session;

  const items = changeStatus(session.items, id, "pending", session.storeId);
  return session.phase === "finished"
    ? advanceSession(session, items, item.order)
    : updateItems(session, items);
}

export function getProgress(session: ShoppingSession): { total: number; completed: number; skipped: number } {
  return {
    total: session.items.length,
    completed: session.items.filter((item) => item.status === "completed").length,
    skipped: session.items.filter((item) => item.status === "skipped").length,
  };
}

export function getCompletedByStore(session: ShoppingSession): ReadonlyMap<StoreId, number> {
  const counts = new Map<StoreId, number>();
  for (const item of session.items) {
    if (item.status === "completed" && item.completedStoreId !== null) {
      counts.set(item.completedStoreId, (counts.get(item.completedStoreId) ?? 0) + 1);
    }
  }
  return counts;
}
