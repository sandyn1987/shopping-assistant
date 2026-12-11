import { addItem, canStartShopping, editKeyword, moveItem } from "../../../src/core/listManager";
import { formatShoppingList, parseShoppingList } from "../../../src/core/listParser";
import { SearchController } from "../../../src/core/searchController";
import {
  deleteItem, getActiveItem, getCompletedByStore, getProgress, markActiveItem, prepareList, reopenItem, selectItem,
  showResults, startShopping, switchStore, updateItems,
} from "../../../src/core/sessionManager";
import type { ItemStatus, ShoppingSession } from "../../../src/core/types";
import { createAutoSave } from "./autoSave";
import type { SaveStatus } from "./autoSave";
import { byId, copyText, registerWorker } from "./dom";
import { openSessionStore } from "./indexedDb";
import { openAfterSave } from "./navigation";
import { newShoppingData, rememberEditedKeyword } from "./shoppingData";
import type { ShoppingData } from "./shoppingData";
import { createPwaStoreRegistry, storeHomeUrl, supportedStoreIds } from "./stores";
import "./style.css";

const registry = createPwaStoreRegistry(async (url) => { window.location.assign(url.href); });
const stores = registry.list();
const search = new SearchController(registry);
const statusLabels: Record<ItemStatus, string> = { pending: "未処理", completed: "✓ 追加済み", skipped: "保留" };

const listText = byId<HTMLTextAreaElement>("list-text");
const itemText = byId<HTMLInputElement>("item-text");
const start = byId<HTMLButtonElement>("start-shopping");
const storeSelectors = [byId<HTMLSelectElement>("prepare-store"), byId<HTMLSelectElement>("run-store")];
const editItems = byId<HTMLOListElement>("edit-items");
const runItems = byId<HTMLOListElement>("run-items");
const keyword = byId<HTMLInputElement>("item-keyword");
const keywordView = byId("keyword-view");
const keywordEditor = byId("keyword-editor");
const editKeywordButton = byId<HTMLButtonElement>("edit-keyword");
const finishKeyword = byId<HTMLButtonElement>("finish-keyword");
const searchButton = byId<HTMLButtonElement>("search");
const copyKeyword = byId<HTMLButtonElement>("copy-search-keyword");
const listShare = byId<HTMLDetailsElement>("list-share");
const shareText = byId<HTMLTextAreaElement>("share-text");
const shareStatus = byId("share-status");
const openHome = byId<HTMLButtonElement>("open-store");
const searchStatus = byId("search-status");
const saveStatus = byId("save-status");
const connectionStatus = byId("connection-status");
const retry = byId<HTMLButtonElement>("retry-save");
const clearMemory = byId<HTMLButtonElement>("clear-keyword-memory");
const complete = byId<HTMLButtonElement>("mark-completed");
const skip = byId<HTMLButtonElement>("mark-skipped");
const edit = byId<HTMLButtonElement>("edit-list");
const restart = byId<HTMLButtonElement>("new-shopping");
const results = byId<HTMLButtonElement>("show-results");
const progressDetails = byId<HTMLDetailsElement>("shopping-progress");
let data = newShoppingData(crypto.randomUUID());
let save: ((data: ShoppingData) => Promise<boolean>) | undefined;
let opening = false;
let editingKeyword = false;
let displayedPhase: ShoppingSession["phase"] | undefined;
let keywordEdit: { itemId: string; before: string } | undefined;
let offlineCache: "preparing" | "ready" | "unavailable" = "preparing";

function reportSave(status: SaveStatus): void {
  const messages: Record<SaveStatus, string> = {
    saving: "保存中…",
    saved: "端末に保存済み",
    failed: "保存できませんでした。この画面に変更を保持しています。",
    conflict: "別の画面で保存されました。ここでの変更は保存されていません。保存済みの内容は再読み込みで確認できます。",
  };
  saveStatus.textContent = messages[status];
  saveStatus.classList.toggle("error", status === "failed" || status === "conflict");
  retry.hidden = status !== "failed";
}

function change(next: ShoppingData): void {
  const memoriesChanged = next.keywordMemories !== data.keywordMemories;
  const itemsChanged = next.session.items !== data.session.items;
  data = next;
  void save?.(data);
  if (memoriesChanged) renderMemoryControls();
  if (itemsChanged) renderListShare();
}

function changeSession(session: ShoppingSession): void {
  if (session !== data.session) change({ ...data, session });
}

function updateKeyword(itemId: string, value: string): void {
  const item = data.session.items.find((entry) => entry.id === itemId);
  if (!item || item.searchKeyword === value) return;
  if (keywordEdit?.itemId !== itemId) {
    commitKeyword();
    keywordEdit = { itemId, before: item.searchKeyword };
  }
  changeSession(updateItems(data.session, editKeyword(data.session.items, itemId, value)));
}

function commitKeyword(): void {
  if (!keywordEdit) return;
  const { itemId, before } = keywordEdit;
  keywordEdit = undefined;
  const next = rememberEditedKeyword(data, itemId, before, new Date().toISOString());
  if (next !== data) change(next);
}

function renderMemoryControls(): void {
  const count = Object.keys(data.keywordMemories).length;
  byId("memory-count").textContent = `記憶した品目 ${count} 件`;
  clearMemory.disabled = opening || count === 0;
}

function renderListShare(): void {
  const text = formatShoppingList(data.session.items);
  listShare.hidden = text === "";
  if (shareText.value !== text) {
    shareText.defaultValue = text;
    shareText.value = text;
    shareStatus.textContent = "";
  }
}

function button(label: string, clicked: () => void): HTMLButtonElement {
  const control = document.createElement("button");
  control.type = "button";
  control.textContent = label;
  control.addEventListener("click", clicked);
  return control;
}

function renderPrepareControls(): void {
  byId<HTMLButtonElement>("load-list").disabled = data.draftText.trim() === "";
  byId<HTMLButtonElement>("add-item").disabled = data.itemDraft.trim() === "";
  start.disabled = !canStartShopping(data.session.items);
  byId("empty-list").hidden = data.session.items.length > 0;
  byId("start-hint").hidden = data.session.items.length === 0 || !start.disabled;
}

function renderPrepare(): void {
  listText.value = data.draftText;
  itemText.value = data.itemDraft;
  const { items } = data.session;
  editItems.replaceChildren(...items.map((item, index) => {
    const row = document.createElement("li");
    const name = document.createElement("span");
    name.className = "item-name";
    name.textContent = item.name;
    const label = document.createElement("label");
    label.textContent = "検索キーワード";
    label.htmlFor = `edit-keyword-${index}`;
    const field = document.createElement("input");
    field.id = label.htmlFor;
    field.setAttribute("aria-label", `${item.name}の検索キーワード`);
    field.value = item.searchKeyword;
    field.addEventListener("input", () => {
      updateKeyword(item.id, field.value);
      renderPrepareControls();
    });
    field.addEventListener("change", commitKeyword);
    field.addEventListener("keydown", (event) => {
      if (event.key === "Enter" && !event.isComposing) commitKeyword();
    });
    const actions = document.createElement("div");
    actions.className = "row-actions";
    const move = (direction: -1 | 1, caption: string): HTMLButtonElement => {
      const control = button(caption, () => {
        commitKeyword();
        changeSession(updateItems(data.session, moveItem(data.session.items, item.id, direction)));
        renderPrepare();
        byId(`edit-keyword-${index + direction}`).focus();
      });
      control.setAttribute("aria-label", `${item.name}を${caption}`);
      control.disabled = index + direction < 0 || index + direction >= items.length;
      return control;
    };
    const remove = button("削除", () => {
      commitKeyword();
      changeSession(deleteItem(data.session, item.id));
      renderPrepare();
      const nextIndex = Math.min(index, data.session.items.length - 1);
      (nextIndex >= 0 ? byId(`edit-keyword-${nextIndex}`) : itemText).focus();
    });
    remove.setAttribute("aria-label", `${item.name}を削除`);
    actions.append(move(-1, "上へ"), move(1, "下へ"), remove);
    row.append(name, label, field, actions);
    return row;
  }));
  renderPrepareControls();
}

function renderSearchControls(): void {
  const searchKeyword = getActiveItem(data.session)?.searchKeyword.trim() ?? "";
  copyKeyword.disabled = opening || searchKeyword === "";
  searchButton.disabled = copyKeyword.disabled || !navigator.onLine;
  openHome.disabled = opening || !navigator.onLine;
  keyword.readOnly = opening;
  editKeywordButton.disabled = finishKeyword.disabled = opening;
  complete.disabled = skip.disabled = edit.disabled = restart.disabled = results.disabled = opening;
  storeSelectors.forEach((select) => { select.disabled = opening; });
  runItems.querySelectorAll<HTMLButtonElement>("button").forEach((control) => {
    control.disabled = opening;
  });
}

function selectedStoreName(): string {
  return registry.get(data.session.storeId)?.name ?? "利用サービス";
}

function renderStore(): void {
  const name = selectedStoreName();
  storeSelectors.forEach((select) => { select.value = data.session.storeId; });
  searchButton.textContent = `${name}で検索`;
  openHome.textContent = `${name}のトップを開く`;
  byId("start-search-hint").textContent = `買い物を始めると、この画面で${name}を開きます。`;
  byId("select-item-hint").textContent = `品目を選ぶと、${name}で検索します。`;
}

function renderConnection(): void {
  const online = navigator.onLine;
  connectionStatus.textContent = online
    ? (offlineCache === "ready" ? "オフラインでもリストと進捗を使えます。" :
      offlineCache === "unavailable" ? "オフライン用のファイルを準備できませんでした。" : "")
    : "オフラインです。リストと進捗は使えます。商品検索は通信が必要です。";
  complete.textContent = online ? "追加済み・次を検索" : "追加済み・次へ";
  skip.textContent = online ? "保留・次を検索" : "保留・次へ";
  byId("start-search-hint").hidden = !online;
  byId("select-item-hint").hidden = !online;
  renderSearchControls();
}

function renderActiveKeyword(): void {
  const value = getActiveItem(data.session)?.searchKeyword ?? "";
  keywordView.hidden = editingKeyword;
  keywordEditor.hidden = !editingKeyword;
  byId("saved-keyword").textContent = value.trim() ? value : "未入力";
  if (editingKeyword && keyword.value !== value) keyword.value = value;
  renderSearchControls();
}

function beginKeywordEdit(): void {
  if (opening || !getActiveItem(data.session)) return;
  editingKeyword = true;
  renderActiveKeyword();
  keyword.focus();
}

function setSearchStatus(message: string, failed = false): void {
  searchStatus.textContent = message;
  searchStatus.classList.toggle("error", failed);
}

async function openStore(open: () => boolean | Promise<boolean>): Promise<void> {
  if (opening || !navigator.onLine) return;
  commitKeyword();
  const name = selectedStoreName();
  opening = true;
  editingKeyword = false;
  renderMemoryControls();
  renderActiveKeyword();
  setSearchStatus(`進捗を保存して${name}を開きます…`);
  const result = await openAfterSave(() => save?.(data), () => navigator.onLine && open());
  opening = false;
  renderMemoryControls();
  switch (result) {
    case "requested":
      setSearchStatus(`${name}から戻ったら、追加済みまたは保留を選んでください。`);
      break;
    case "not-saved":
      setSearchStatus(`進捗を保存できなかったため、${name}を開けませんでした。`, true);
      break;
    case "rejected":
      setSearchStatus(navigator.onLine
        ? `${name}を開けませんでした。再検索するか、下の手動検索をお試しください。`
        : "オフラインです。接続が戻ってから検索してください。", true);
      break;
  }
  renderSearchControls();
}

function runSearch(): void {
  const { session } = data;
  const active = getActiveItem(session);
  if (!active || opening || !navigator.onLine) return;
  if (!active.searchKeyword.trim()) {
    setSearchStatus("検索キーワードを入力してください。", true);
    return;
  }
  void openStore(async () => {
    await search.search(session.storeId, active.searchKeyword);
    return search.state.status === "success";
  });
}

function presentShopping(session: ShoppingSession, autoSearch = false): void {
  commitKeyword();
  editingKeyword = false;
  changeSession(session);
  render();
  if (autoSearch) runSearch();
}

function renderRun(): void {
  const session = data.session;
  const active = getActiveItem(session);
  const progress = getProgress(session);
  byId("progress-text").textContent = `追加済み ${progress.completed} / ${progress.total} ・ 保留 ${progress.skipped}`;
  const storeProgress = getCompletedByStore(session);
  byId("store-progress").textContent = stores.map(({ id, name }) => `${name} ${storeProgress.get(id) ?? 0}件`).join(" ・ ");
  const bar = byId<HTMLProgressElement>("progress-bar");
  bar.max = Math.max(1, progress.total);
  bar.value = progress.completed;
  byId("current").hidden = !active;
  byId("current-item-heading").textContent = active?.name ?? "";
  setSearchStatus("");
  results.hidden = progress.completed + progress.skipped < progress.total;
  byId("results").hidden = session.phase !== "finished";
  byId("results-heading").textContent = progress.skipped ? "未処理品目はありません" : "すべて追加済みです";
  byId("results-detail").textContent = progress.skipped ? "買い物リストから保留品目を選んで再検索できます。" : "";
  runItems.replaceChildren(...session.items.map((item) => {
    const row = document.createElement("li");
    const choice = button("", () => presentShopping(selectItem(data.session, item.id), true));
    choice.setAttribute("aria-pressed", String(item.id === active?.id));
    choice.classList.toggle("completed", item.status === "completed");
    const name = document.createElement("span");
    name.textContent = item.name;
    const status = document.createElement("span");
    status.className = "item-status";
    const completedAt = item.completedStoreId === null ? undefined : registry.get(item.completedStoreId)?.name;
    const label = completedAt ? `${statusLabels[item.status]}（${completedAt}）` : statusLabels[item.status];
    status.textContent = item.id === active?.id ? `${label} ・ 選択中` : label;
    choice.append(name, status);
    row.append(choice);
    if (item.status !== "pending") {
      const reopen = button("未処理に戻す", () => {
        const runAgain = data.session.phase === "finished";
        presentShopping(reopenItem(data.session, item.id), runAgain);
      });
      reopen.className = "reopen";
      reopen.setAttribute("aria-label", `${item.name}を未処理に戻す`);
      row.append(reopen);
    }
    return row;
  }));
  renderActiveKeyword();
}

function render(): void {
  const { phase } = data.session;
  const preparing = phase === "prepare";
  if (displayedPhase !== phase) {
    progressDetails.open = phase === "finished";
    displayedPhase = phase;
    editingKeyword = false;
  }
  renderStore();
  byId("prepare").hidden = !preparing;
  byId("run").hidden = preparing;
  if (preparing) renderPrepare();
  else renderRun();
}

for (const select of storeSelectors) {
  select.append(...stores.map(({ id, name }) => new Option(name, id)));
  select.addEventListener("change", () => {
    if (opening) {
      renderStore();
      return;
    }
    presentShopping(switchStore(data.session, select.value, supportedStoreIds));
  });
}

listText.addEventListener("input", () => {
  change({ ...data, draftText: listText.value });
  renderPrepareControls();
});
itemText.addEventListener("input", () => {
  change({ ...data, itemDraft: itemText.value });
  renderPrepareControls();
});
byId("list-form").addEventListener("submit", (event) => {
  event.preventDefault();
  commitKeyword();
  const parsed = parseShoppingList(data.draftText, crypto.randomUUID(), data.keywordMemories);
  if (!parsed.length || (data.session.items.length && !window.confirm("現在のリストと進捗を置き換えますか？"))) return;
  presentShopping(updateItems(data.session, parsed));
});
byId("item-form").addEventListener("submit", (event) => {
  event.preventDefault();
  commitKeyword();
  const items = addItem(data.session.items, data.itemDraft, crypto.randomUUID(), data.keywordMemories);
  if (items === data.session.items) return;
  change({ ...data, itemDraft: "", session: updateItems(data.session, items) });
  renderPrepare();
});
start.addEventListener("click", () => presentShopping(startShopping(data.session), true));
edit.addEventListener("click", () => presentShopping(prepareList(data.session)));
restart.addEventListener("click", () => {
  if (!window.confirm("現在の買い物リストと進捗を削除しますか？")) return;
  commitKeyword();
  change(newShoppingData(crypto.randomUUID(), data.keywordMemories, data.session.storeId));
  render();
});
keyword.addEventListener("input", () => {
  const active = getActiveItem(data.session);
  if (!editingKeyword || !active) return;
  updateKeyword(active.id, keyword.value);
  renderActiveKeyword();
});
editKeywordButton.addEventListener("click", beginKeywordEdit);
finishKeyword.addEventListener("click", () => {
  commitKeyword();
  editingKeyword = false;
  renderActiveKeyword();
  editKeywordButton.focus();
});
byId("search-form").addEventListener("submit", (event) => {
  event.preventDefault();
  runSearch();
});
copyKeyword.addEventListener("click", () => {
  const value = getActiveItem(data.session)?.searchKeyword.trim() ?? "";
  void copyText(keyword, value, setSearchStatus, beginKeywordEdit);
});
byId("copy-list").addEventListener("click", () => {
  renderListShare();
  void copyText(shareText, shareText.value, (message) => { shareStatus.textContent = message; });
});
openHome.addEventListener("click", () => {
  const url = storeHomeUrl(data.session.storeId);
  if (!url) return;
  void openStore(() => {
    window.location.assign(url);
    return true;
  });
});
complete.addEventListener("click", () => presentShopping(markActiveItem(data.session, "completed"), true));
skip.addEventListener("click", () => presentShopping(markActiveItem(data.session, "skipped"), true));
results.addEventListener("click", () => presentShopping(showResults(data.session)));
retry.addEventListener("click", () => { void save?.(data); });
clearMemory.addEventListener("click", () => {
  if (window.confirm("記憶した検索キーワードをすべて消去しますか？ 現在の買い物リストは残ります。")) {
    keywordEdit = undefined;
    change({ ...data, keywordMemories: {} });
  }
});
window.addEventListener("online", renderConnection);
window.addEventListener("offline", renderConnection);
window.addEventListener("pageshow", (event) => {
  if (event.persisted) {
    opening = false;
    renderMemoryControls();
  }
  renderConnection();
  renderActiveKeyword();
});
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") {
    renderConnection();
    renderActiveKeyword();
  }
});

async function initialize(): Promise<void> {
  try {
    const store = await openSessionStore(indexedDB, new URL(".", location.href).pathname);
    const saved = await store.read();
    if (saved) data = saved.data;
    save = createAutoSave(store, saved?.revision ?? 0, reportSave);
    saveStatus.textContent = saved ? "端末の買い物データを復元しました" : "変更は端末に自動で保存されます";
  } catch {
    saveStatus.textContent = "端末のデータを読み込めませんでした。現在の変更は保存されません。";
    saveStatus.classList.add("error");
  }
  render();
  renderListShare();
  renderMemoryControls();
  renderConnection();
  byId("shopping-app").hidden = false;
}

void initialize();
if (import.meta.env.PROD) {
  if ("serviceWorker" in navigator) {
    registerWorker(() => {
      offlineCache = "unavailable";
      renderConnection();
    });
    void navigator.serviceWorker.ready.then(() => {
      offlineCache = "ready";
      renderConnection();
    });
  } else {
    offlineCache = "unavailable";
  }
}
