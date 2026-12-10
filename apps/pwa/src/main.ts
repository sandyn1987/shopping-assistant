import { appendLog, chooseItem, completeAndAdvance, initialState, isSearchMode, sampleItems, searchModes } from "./state";
import type { LogEntry } from "./state";
import { loadState, saveState } from "./storage";
import { createSearchLauncher, searchUrl } from "./search";
import "./style.css";

function byId<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Missing element #${id}`);
  return node as T;
}

const storage = {
  getItem: (key: string) => window.localStorage.getItem(key),
  setItem: (key: string, value: string) => window.localStorage.setItem(key, value),
};
const restored = loadState(storage);
let state = restored.state;
const launch = createSearchLauncher(window);
const keyword = byId<HTMLInputElement>("keyword");
const mode = byId<HTMLSelectElement>("search-mode");
const searchButton = byId<HTMLButtonElement>("search");
const advanceButton = byId<HTMLButtonElement>("advance");
const copyKeyword = byId<HTMLButtonElement>("copy-keyword");
const logs = byId<HTMLTextAreaElement>("logs");
const copyLog = byId<HTMLButtonElement>("copy-log");
const clearLog = byId<HTMLButtonElement>("clear-log");
const notice = byId("notice");
const logNotice = byId("log-notice");

const rows = sampleItems.map((name, index) => {
  const row = document.createElement("li");
  const button = document.createElement("button");
  const label = document.createElement("span");
  const status = document.createElement("span");
  button.type = "button";
  label.textContent = name;
  status.className = "item-status";
  button.append(label, status);
  button.addEventListener("click", () => {
    state = chooseItem(state, index);
    setNotice("");
    save();
    render();
  });
  row.append(button);
  byId("sample-list").append(row);
  return { button, status };
});

function displayMode(): string {
  const standalone = (navigator as Navigator & { standalone?: boolean }).standalone;
  if (standalone === true || window.matchMedia?.("(display-mode: standalone)").matches) return "ホーム画面から起動";
  if (standalone === false || window.matchMedia?.("(display-mode: browser)").matches) return "ブラウザ";
  return "不明";
}

function setNotice(text: string, failed = false): void {
  notice.textContent = text;
  notice.classList.toggle("error", failed);
}

function eventLog(kind: LogEntry["kind"], result: string): LogEntry {
  return { at: new Date().toISOString(), kind, result };
}

function save(logSuccess = false): boolean {
  const written = logSuccess ? appendLog(state, eventLog("保存", "端末に保存しました")) : state;
  if (saveState(storage, written)) {
    state = written;
    return true;
  }
  state = appendLog(state, eventLog("保存", "端末に保存できませんでした"));
  setNotice("端末に保存できませんでした。", true);
  return false;
}

function render(): void {
  if (keyword.value !== state.keyword) keyword.value = state.keyword;
  mode.value = state.mode;
  searchButton.disabled = copyKeyword.disabled = !state.keyword.trim();
  advanceButton.disabled = state.current === null;
  byId("progress").textContent = `追加済み ${state.completed.length} / ${sampleItems.length}`;
  rows.forEach(({ button, status }, index) => {
    const current = index === state.current;
    const completed = state.completed.includes(index);
    button.setAttribute("aria-pressed", String(current));
    button.classList.toggle("completed", completed);
    status.textContent = (completed ? "追加済み" : "未処理") + (current ? "・選択中" : "");
  });
  const text = state.logs.map((entry) => {
    const header = `${entry.at} ${entry.kind} ${entry.result}`;
    return entry.kind === "検索" && entry.mode ? `${header}\n${searchModes[entry.mode]}｜${entry.keyword}\n${entry.url}` : header;
  }).join("\n\n");
  if (logs.value !== text) logs.value = text;
  logs.placeholder = "操作ログはまだありません。";
  copyLog.disabled = clearLog.disabled = state.logs.length === 0;
}

function runSearch(): void {
  const url = searchUrl(state.keyword);
  if (!url) return;

  const entry: LogEntry = {
    ...eventLog("検索", "起動処理の呼び出し前"), keyword: state.keyword.trim(), mode: state.mode, url: url.href,
  };
  state = appendLog(state, entry);
  const canLaunch = save(true);
  // Keep saving and navigation inside the original click or submit event for iPhone Safari.
  const outcome = canLaunch ? launch(url, state.mode) : { accepted: false, result: "保存できないため検索を中止しました" };
  state = { ...state, logs: state.logs.map((log) => log === entry ? { ...entry, result: outcome.result } : log) };
  setNotice(outcome.result, !outcome.accepted);
  if (canLaunch) save();
  render();
}

async function copyText(field: HTMLInputElement | HTMLTextAreaElement, text: string, show: (message: string) => void): Promise<void> {
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
    show("コピーしました。");
  } catch {
    field.focus();
    field.select();
    show("自動でコピーできませんでした。欄から手動でコピーしてください。");
  }
}

keyword.addEventListener("input", () => {
  state = { ...state, keyword: keyword.value };
  setNotice("");
  save();
  render();
});
mode.addEventListener("change", () => {
  if (!isSearchMode(mode.value)) return;
  state = { ...state, mode: mode.value };
  setNotice("");
  save();
  render();
});
byId<HTMLFormElement>("search-form").addEventListener("submit", (event) => {
  event.preventDefault();
  runSearch();
});
copyKeyword.addEventListener("click", () => void copyText(keyword, state.keyword.trim(), setNotice));
advanceButton.addEventListener("click", () => {
  if (state.current === null) return;
  state = completeAndAdvance(state);
  if (state.current !== null) runSearch();
  else {
    setNotice("サンプルリストはすべて追加済みです。");
    save(true);
    render();
  }
});
byId<HTMLButtonElement>("reset").addEventListener("click", () => {
  if (!window.confirm("サンプルの進捗と検索キーワードを初期値に戻しますか？")) return;
  state = { ...initialState(), logs: state.logs, mode: state.mode };
  setNotice("サンプルを初期値に戻しました。");
  save(true);
  render();
});

copyLog.addEventListener("click", () => void copyText(logs, logs.value, (text) => { logNotice.textContent = text; }));
clearLog.addEventListener("click", () => {
  if (!window.confirm("操作ログを消去しますか？")) return;
  state = { ...state, logs: [] };
  logNotice.textContent = save() ? "操作ログを消去しました。" : "端末に保存されたログを消去できませんでした。";
  render();
});

function recordPageEvent(result: string): void {
  state = appendLog(state, eventLog("復帰", result));
  save();
  render();
}

window.addEventListener("pageshow", (event) => {
  recordPageEvent(event.persisted ? "履歴キャッシュからページを復帰しました" : "ページを表示しました");
});
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") recordPageEvent("ページが前面に戻りました");
});

byId("display-mode").textContent = displayMode();
state = appendLog(state, eventLog("復元", restored.result));
render();

if (import.meta.env.PROD && "serviceWorker" in navigator) {
  const worker = new URL("sw.js", new URL(import.meta.env.BASE_URL, location.href));
  void navigator.serviceWorker.register(worker).catch(() => {
    setNotice("Service Workerを登録できませんでした。", true);
  });
}
