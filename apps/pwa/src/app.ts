import { greenBeansHomeUrl, GreenBeansAdapter } from "../../../src/adapters/greenBeans";
import { StoreRegistry } from "../../../src/adapters/storeRegistry";
import { addItem, canStartShopping, editKeyword, moveItem } from "../../../src/core/listManager";
import { parseShoppingList } from "../../../src/core/listParser";
import { SearchController } from "../../../src/core/searchController";
import {
  deleteItem, getActiveItem, getProgress, markActiveItem, prepareList, reopenItem, selectItem, showResults,
  startShopping, updateItems,
} from "../../../src/core/sessionManager";
import type { ItemStatus, ShoppingSession } from "../../../src/core/types";
import { createAutoSave } from "./autoSave";
import type { SaveStatus } from "./autoSave";
import { byId, copyText, registerWorker } from "./dom";
import { openSessionStore } from "./indexedDb";
import { openAfterSave } from "./navigation";
import { newShoppingData } from "./shoppingData";
import type { ShoppingData } from "./shoppingData";
import "./style.css";

const registry = new StoreRegistry();
registry.register(new GreenBeansAdapter(async (url) => { window.location.assign(url.href); }));
const search = new SearchController(registry);
const statusLabels: Record<ItemStatus, string> = { pending: "未処理", completed: "✓ 追加済み", skipped: "保留" };

const listText = byId<HTMLTextAreaElement>("list-text");
const itemText = byId<HTMLInputElement>("item-text");
const start = byId<HTMLButtonElement>("start-shopping");
const editItems = byId<HTMLOListElement>("edit-items");
const runItems = byId<HTMLOListElement>("run-items");
const keyword = byId<HTMLInputElement>("item-keyword");
const searchButton = byId<HTMLButtonElement>("search");
const copyKeyword = byId<HTMLButtonElement>("copy-search-keyword");
const openHome = byId<HTMLButtonElement>("open-store");
const searchStatus = byId("search-status");
const saveStatus = byId("save-status");
const retry = byId<HTMLButtonElement>("retry-save");
const complete = byId<HTMLButtonElement>("mark-completed");
const skip = byId<HTMLButtonElement>("mark-skipped");
const edit = byId<HTMLButtonElement>("edit-list");
const restart = byId<HTMLButtonElement>("new-shopping");
const results = byId<HTMLButtonElement>("show-results");
let data = newShoppingData(crypto.randomUUID());
let save: ((data: ShoppingData) => Promise<boolean>) | undefined;
let opening = false;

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
  data = next;
  void save?.(data);
}

function changeSession(session: ShoppingSession): void {
  if (session !== data.session) change({ ...data, session });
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
      changeSession(updateItems(data.session, editKeyword(data.session.items, item.id, field.value)));
      renderPrepareControls();
    });
    const actions = document.createElement("div");
    actions.className = "row-actions";
    const move = (direction: -1 | 1, caption: string): HTMLButtonElement => {
      const control = button(caption, () => {
        changeSession(updateItems(data.session, moveItem(data.session.items, item.id, direction)));
        renderPrepare();
        byId(`edit-keyword-${index + direction}`).focus();
      });
      control.setAttribute("aria-label", `${item.name}を${caption}`);
      control.disabled = index + direction < 0 || index + direction >= items.length;
      return control;
    };
    const remove = button("削除", () => {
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
  searchButton.disabled = copyKeyword.disabled = opening || keyword.value.trim() === "";
  keyword.readOnly = openHome.disabled = opening;
  complete.disabled = skip.disabled = edit.disabled = restart.disabled = results.disabled = opening;
  runItems.querySelectorAll<HTMLButtonElement>("button").forEach((control) => {
    control.disabled = opening;
  });
}

function setSearchStatus(message: string, failed = false): void {
  searchStatus.textContent = message;
  searchStatus.classList.toggle("error", failed);
}

async function openStore(open: () => boolean | Promise<boolean>): Promise<void> {
  if (opening) return;
  opening = true;
  renderSearchControls();
  setSearchStatus("進捗を保存してGreen Beansを開きます…");
  const result = await openAfterSave(() => save?.(data), open);
  opening = false;
  switch (result) {
    case "requested":
      setSearchStatus("Green Beansから戻ったら、追加済みまたは保留を選んでください。");
      break;
    case "not-saved":
      setSearchStatus("進捗を保存できなかったため、Green Beansを開けませんでした。", true);
      break;
    case "rejected":
      setSearchStatus("Green Beansを開けませんでした。再検索するか、下の手動検索をお試しください。", true);
      break;
  }
  renderSearchControls();
}

function runSearch(): void {
  const { session } = data;
  const active = getActiveItem(session);
  if (!active || opening) return;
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
  changeSession(session);
  render();
  if (autoSearch) runSearch();
}

function renderRun(): void {
  const session = data.session;
  const active = getActiveItem(session);
  const progress = getProgress(session);
  byId("progress-text").textContent = `追加済み ${progress.completed} / ${progress.total} ・ 保留 ${progress.skipped}`;
  const bar = byId<HTMLProgressElement>("progress-bar");
  bar.max = Math.max(1, progress.total);
  bar.value = progress.completed;
  byId("current").hidden = !active;
  byId("current-item-heading").textContent = active?.name ?? "";
  keyword.value = active?.searchKeyword ?? "";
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
    status.textContent = item.id === active?.id ? `${statusLabels[item.status]} ・ 選択中` : statusLabels[item.status];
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
  renderSearchControls();
}

function render(): void {
  const preparing = data.session.phase === "prepare";
  byId("prepare").hidden = !preparing;
  byId("run").hidden = preparing;
  if (preparing) renderPrepare();
  else renderRun();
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
  const parsed = parseShoppingList(data.draftText, crypto.randomUUID());
  if (!parsed.length || (data.session.items.length && !window.confirm("現在のリストと進捗を置き換えますか？"))) return;
  presentShopping(updateItems(data.session, parsed));
});
byId("item-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const items = addItem(data.session.items, data.itemDraft, crypto.randomUUID());
  if (items === data.session.items) return;
  change({ ...data, itemDraft: "", session: updateItems(data.session, items) });
  renderPrepare();
});
start.addEventListener("click", () => presentShopping(startShopping(data.session), true));
edit.addEventListener("click", () => presentShopping(prepareList(data.session)));
restart.addEventListener("click", () => {
  if (!window.confirm("現在の買い物リストと進捗を削除しますか？")) return;
  change(newShoppingData(crypto.randomUUID()));
  render();
});
keyword.addEventListener("input", () => {
  const active = getActiveItem(data.session);
  if (!active) return;
  changeSession(updateItems(data.session, editKeyword(data.session.items, active.id, keyword.value)));
  renderSearchControls();
});
byId("search-form").addEventListener("submit", (event) => {
  event.preventDefault();
  runSearch();
});
copyKeyword.addEventListener("click", () => void copyText(keyword, keyword.value.trim(), setSearchStatus));
openHome.addEventListener("click", () => void openStore(() => {
  window.location.assign(greenBeansHomeUrl);
  return true;
}));
complete.addEventListener("click", () => presentShopping(markActiveItem(data.session, "completed"), true));
skip.addEventListener("click", () => presentShopping(markActiveItem(data.session, "skipped"), true));
results.addEventListener("click", () => presentShopping(showResults(data.session)));
retry.addEventListener("click", () => { void save?.(data); });
window.addEventListener("pageshow", (event) => {
  if (event.persisted) {
    opening = false;
    renderSearchControls();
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
  byId("shopping-app").hidden = false;
}

void initialize();
registerWorker(() => { /* Online shopping flow remains available if the service worker cannot install. */ });
