import { isAppData, isRecord } from "../core/appData";
import type { AppData } from "../core/types";

const DATA_KEY = "shoppingAssistant";
const LOAD_MESSAGE = "load-shopping-assistant";
const SAVE_MESSAGE = "save-shopping-assistant";

interface Stamp {
  clientId: string;
  sequence: number;
}

interface SavedData {
  data: AppData;
  stamp: Stamp;
}

interface SaveRequest extends SavedData {
  type: typeof SAVE_MESSAGE;
  base: Stamp | null;
  resetInvalid: boolean;
}

export type SaveResult = "saved" | "conflict" | "error";
type LoadResult = { status: "loaded"; saved: SavedData | null } | { status: "invalid" | "error" };

export class InvalidSavedDataError extends Error {}

function isStamp(value: unknown): value is Stamp {
  return isRecord(value) && typeof value.clientId === "string" && value.clientId.length > 0 &&
    typeof value.sequence === "number" && Number.isSafeInteger(value.sequence) && value.sequence > 0;
}

function isSavedData(value: unknown): value is SavedData {
  return isRecord(value) && isStamp(value.stamp) && isAppData(value.data);
}

function isSaveRequest(value: unknown): value is SaveRequest {
  return isRecord(value) && value.type === SAVE_MESSAGE && (value.base === null || isStamp(value.base)) &&
    typeof value.resetInvalid === "boolean" && isSavedData(value);
}

async function readSaved(): Promise<SavedData | null> {
  const values = await chrome.storage.local.get(DATA_KEY);
  const saved: unknown = values[DATA_KEY];
  if (saved === undefined) return null;
  if (!isSavedData(saved)) throw new InvalidSavedDataError();
  return saved;
}

export class AppStorage {
  private readonly clientId = crypto.randomUUID();
  private sequence = 0;
  private base: Stamp | null = null;

  async load(): Promise<AppData | null> {
    const result: unknown = await chrome.runtime.sendMessage({ type: LOAD_MESSAGE });
    if (isRecord(result) && result.status === "invalid") throw new InvalidSavedDataError();
    if (!isRecord(result) || result.status !== "loaded") throw new Error("Unable to read saved shopping data");
    const saved = result.saved;
    if (saved !== null && !isSavedData(saved)) throw new InvalidSavedDataError();
    this.base = saved?.stamp ?? null;
    return saved?.data ?? null;
  }

  async save(data: AppData, resetInvalid = false): Promise<SaveResult> {
    const request: SaveRequest = {
      type: SAVE_MESSAGE,
      data,
      stamp: { clientId: this.clientId, sequence: ++this.sequence },
      base: this.base,
      resetInvalid,
    };
    try {
      const result: unknown = await chrome.runtime.sendMessage(request);
      return result === "saved" || result === "conflict" ? result : "error";
    } catch {
      return "error";
    }
  }
}

async function loadResult(): Promise<LoadResult> {
  try {
    return { status: "loaded", saved: await readSaved() };
  } catch (error) {
    return { status: error instanceof InvalidSavedDataError ? "invalid" : "error" };
  }
}

async function writeSaved({ data, stamp, base, resetInvalid }: SaveRequest): Promise<SaveResult> {
  let saved: SavedData | null;
  try {
    saved = await readSaved();
  } catch (error) {
    if (!resetInvalid || !(error instanceof InvalidSavedDataError)) throw error;
    saved = null;
  }

  const previous = saved?.stamp ?? null;
  if (previous?.clientId === stamp.clientId) {
    if (previous.sequence >= stamp.sequence) return "saved";
  } else if (previous?.clientId !== base?.clientId || previous?.sequence !== base?.sequence) {
    return "conflict";
  }

  await chrome.storage.local.set({ [DATA_KEY]: { data, stamp } satisfies SavedData });
  return "saved";
}

export function registerStorageWriter(): void {
  let queue = Promise.resolve();
  chrome.runtime.onMessage.addListener((message: unknown, sender, respond) => {
    if (sender.id !== chrome.runtime.id || !isRecord(message)) return;
    if (message.type === LOAD_MESSAGE) {
      const read = queue.then(loadResult);
      queue = read.then(() => undefined);
      void read.then(respond);
      return true;
    }
    if (!isSaveRequest(message)) return;

    // Keeping pending writes in the worker lets them finish after the panel closes.
    const write = queue.then(() => writeSaved(message));
    queue = write.then(() => undefined, () => undefined);
    void write.then(respond, () => respond("error"));
    return true;
  });
}
