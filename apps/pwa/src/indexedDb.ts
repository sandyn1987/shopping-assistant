import { isRecord } from "../../../src/core/appData";
import { restoreShoppingData } from "./shoppingData";
import type { ShoppingData } from "./shoppingData";

const storeName = "shopping";
const recordKey = "current";

interface SavedShopping {
  revision: number;
  data: ShoppingData;
}

export interface SessionStore {
  read(): Promise<SavedShopping | null>;
  write(data: ShoppingData, previousRevision: number): Promise<number>;
}

export class StorageConflict extends Error {}

function readRecord(value: unknown): SavedShopping | null {
  if (value === undefined) return null;
  if (isRecord(value) && typeof value.revision === "number" &&
    Number.isSafeInteger(value.revision) && value.revision >= 1) {
    const data = restoreShoppingData(value.data);
    if (data) return { revision: value.revision, data };
  }
  throw new Error("Invalid shopping data.");
}

export function openSessionStore(factory: IDBFactory, directory: string): Promise<SessionStore> {
  return new Promise((resolve, reject) => {
    const request = factory.open(`shopping-assistant-pwa:${directory}`, 1);
    let blocked = false;
    request.onblocked = () => {
      blocked = true;
      reject(new Error("The database is blocked by another page."));
    };
    request.onupgradeneeded = () => request.result.createObjectStore(storeName);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const database = request.result;
      if (blocked) {
        database.close();
        return;
      }
      database.onversionchange = () => database.close();
      resolve({
        read: () => new Promise((done, fail) => {
          const transaction = database.transaction(storeName, "readonly");
          const record = transaction.objectStore(storeName).get(recordKey);
          transaction.onabort = () => fail(transaction.error);
          transaction.oncomplete = () => {
            try {
              done(readRecord(record.result));
            } catch (error) {
              fail(error);
            }
          };
        }),
        write: (data, previousRevision) => new Promise((done, fail) => {
          const transaction = database.transaction(storeName, "readwrite");
          const store = transaction.objectStore(storeName);
          const record = store.get(recordKey);
          const revision = previousRevision + 1;
          let failure: unknown;
          transaction.onabort = () => fail(failure ?? transaction.error);
          transaction.oncomplete = () => done(revision);
          // Read and compare in the same transaction, including when two tabs share the database.
          record.onsuccess = () => {
            try {
              if ((readRecord(record.result)?.revision ?? 0) !== previousRevision) {
                throw new StorageConflict("Another page has saved newer shopping data.");
              }
              store.put({ revision, data }, recordKey);
            } catch (error) {
              failure = error;
              transaction.abort();
            }
          };
        }),
      });
    };
  });
}
