import { initialState, isItemIndex, isSearchMode, maxLogs } from "./state";
import type { LogEntry, State } from "./state";

const key = "shopping-assistant-pwa-v0";
export type StoragePort = Pick<Storage, "getItem" | "setItem">;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isLog(value: unknown): value is LogEntry {
  if (!isRecord(value) || typeof value.at !== "string" || typeof value.result !== "string") return false;
  if (value.kind === "検索") {
    return typeof value.keyword === "string" && isSearchMode(value.mode) && typeof value.url === "string";
  }
  return value.kind === "保存" || value.kind === "復元" || value.kind === "復帰";
}

function isState(value: unknown): value is State {
  return isRecord(value) && value.version === 1 && typeof value.keyword === "string" && isSearchMode(value.mode) &&
    (value.current === null || isItemIndex(value.current)) && Array.isArray(value.completed) &&
    value.completed.every(isItemIndex) && new Set(value.completed).size === value.completed.length &&
    Array.isArray(value.logs) && value.logs.every(isLog);
}

export function loadState(storage: StoragePort): { state: State; result: string } {
  let raw: string | null;
  try {
    raw = storage.getItem(key);
  } catch {
    return { state: initialState(), result: "端末のデータを読み込めませんでした" };
  }
  if (raw === null) return { state: initialState(), result: "保存データなし" };

  try {
    const data: unknown = JSON.parse(raw);
    if (isState(data)) return { state: { ...data, logs: data.logs.slice(-maxLogs) }, result: "端末のデータを復元しました" };
  } catch {
    // Damaged JSON and invalid values both restart the sample in memory.
  }
  return { state: initialState(), result: "保存データが破損しているため初期値を使います" };
}

export function saveState(storage: StoragePort, state: State): boolean {
  try {
    storage.setItem(key, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}
