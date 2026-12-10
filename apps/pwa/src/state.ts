export const sampleItems = ["牛乳", "卵", "豚バラ肉", "木綿豆腐", "食パン"] as const;

export const searchModes = {
  same: "A. 同一画面",
  new: "B. 新規タブ",
  named: "C. 名前付きタブ",
} as const;
export type SearchMode = keyof typeof searchModes;

export type LogEntry = {
  at: string;
  kind: "検索" | "保存" | "復元" | "復帰";
  result: string;
  keyword?: string;
  mode?: SearchMode;
  url?: string;
};

export interface State {
  version: 1;
  keyword: string;
  mode: SearchMode;
  current: number | null;
  completed: number[];
  logs: LogEntry[];
}

export const maxLogs = 100;

export function initialState(): State {
  return { version: 1, keyword: sampleItems[0], mode: "same", current: 0, completed: [], logs: [] };
}

export function isSearchMode(value: unknown): value is SearchMode {
  return typeof value === "string" && Object.hasOwn(searchModes, value);
}

export function isItemIndex(index: unknown): index is number {
  return typeof index === "number" && Number.isInteger(index) && index >= 0 && index < sampleItems.length;
}

export function chooseItem(state: State, index: number): State {
  return isItemIndex(index) ? { ...state, current: index, keyword: sampleItems[index] } : state;
}

export function completeAndAdvance(state: State): State {
  const { current } = state;
  if (current === null) return state;

  const completed = Array.from(new Set([...state.completed, current]));
  const pending = sampleItems.map((_, index) => index).filter((index) => !completed.includes(index));
  const next = pending.find((index) => index > current) ?? pending[0] ?? null;
  return { ...state, completed, current: next, keyword: next === null ? "" : sampleItems[next] };
}

export function appendLog(state: State, entry: LogEntry): State {
  return { ...state, logs: [...state.logs, entry].slice(-maxLogs) };
}
