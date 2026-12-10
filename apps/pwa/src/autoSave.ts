import { StorageConflict } from "./indexedDb";
import type { SessionStore } from "./indexedDb";
import type { ShoppingData } from "./shoppingData";

export type SaveStatus = "saving" | "saved" | "failed" | "conflict";

export function createAutoSave(
  store: SessionStore,
  initialRevision: number,
  report: (status: SaveStatus) => void,
): (data: ShoppingData) => Promise<boolean> {
  let revision = initialRevision;
  let queued: ShoppingData | undefined;
  let pending: Promise<boolean> | undefined;
  let conflict = false;

  async function drain(): Promise<boolean> {
    report("saving");
    try {
      while (queued) {
        const current = queued;
        queued = undefined;
        revision = await store.write(current, revision);
      }
      report("saved");
      return true;
    } catch (error) {
      queued = undefined;
      conflict = error instanceof StorageConflict;
      report(conflict ? "conflict" : "failed");
      return false;
    } finally {
      pending = undefined;
    }
  }

  return (data) => {
    if (conflict) return Promise.resolve(false);
    queued = data;
    pending ??= Promise.resolve().then(drain);
    return pending;
  };
}
