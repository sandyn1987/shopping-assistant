import { StorageConflict } from "./indexedDb";
import type { SessionStore } from "./indexedDb";
import type { ShoppingData } from "./shoppingData";

export type SaveStatus = "saving" | "saved" | "failed" | "conflict";

export function createAutoSave(
  store: SessionStore,
  initialRevision: number,
  report: (status: SaveStatus) => void,
): (data: ShoppingData) => void {
  let revision = initialRevision;
  let queued: ShoppingData | undefined;
  let saving = false;
  let conflict = false;

  async function drain(): Promise<void> {
    saving = true;
    report("saving");
    try {
      while (queued) {
        const current = queued;
        queued = undefined;
        revision = await store.write(current, revision);
      }
      report("saved");
    } catch (error) {
      conflict = error instanceof StorageConflict;
      report(conflict ? "conflict" : "failed");
    } finally {
      saving = false;
    }
  }

  return (data) => {
    if (conflict) return;
    queued = data;
    if (!saving) void drain();
  };
}
