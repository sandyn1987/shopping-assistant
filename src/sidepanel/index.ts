import { emptyAppData } from "../core/appData";
import { rememberKeyword } from "../core/keywordMemory";
import { addItem, canStartShopping, editKeyword, moveItem } from "../core/listManager";
import { parseShoppingList } from "../core/listParser";
import { SearchController } from "../core/searchController";
import {
  createSession, deleteItem, getActiveItem, markActiveItem, prepareList, reopenItem,
  selectItem, showResults, startShopping, switchStore, updateItems,
} from "../core/sessionManager";
import { APP_DATA_SCHEMA_VERSION } from "../core/types";
import type { AppData, KeywordMemories, ShoppingItem, ShoppingSession, StoreId } from "../core/types";
import { createShoppingStoreRegistry } from "../infrastructure/shoppingStores";
import { AppStorage, InvalidSavedDataError } from "../infrastructure/storage";
import type { SaveResult } from "../infrastructure/storage";
import { renderPrepare } from "./prepareView";
import type { PrepareActions } from "./prepareView";
import { renderSearchFeedback, renderShopping } from "./shoppingView";
import type { ItemFilter, ShoppingActions } from "./shoppingView";
import { createStorageView } from "./storageView";
import type { StoreOption } from "./storeSelect";
import "./style.css";

const root = document.getElementById("app");
if (!root) throw new Error("Side panel root element is missing.");
const app: HTMLElement = root;

const registry = createShoppingStoreRegistry();
const defaultStoreId = "green";
const stores: StoreOption[] = registry.list().map(({ id, name }) => ({ id, name, available: true }));
const supportedStoreIds = stores.map((store) => store.id);
const storage = new AppStorage();
const dataView = createStorageView(app, () => void clearData("memories"), () => void clearData("all"));

let session = createSession(defaultStoreId, crypto.randomUUID());
let search = new SearchController(registry);
let draftText = "";
let itemDraft = "";
let memories: KeywordMemories = {};
let itemFilter: ItemFilter = "all";
let latestSave = 0;
let resetting = false;
let loadState: "loading" | "ready" | "invalid" | "error" = "loading";

function snapshot(): AppData {
  return { schemaVersion: APP_DATA_SCHEMA_VERSION, draftText, itemDraft, session, keywordMemories: memories };
}

function restore(data: AppData): void {
  draftText = data.draftText;
  itemDraft = data.itemDraft;
  memories = data.keywordMemories;
  session = data.session ?? createSession(defaultStoreId, crypto.randomUUID());
  search = new SearchController(registry);
  itemFilter = "all";
}

function updateDataSettings(): void {
  dataView.updateSettings(loadState === "ready" || loadState === "invalid", Object.keys(memories).length > 0,
    resetting || search.state.status === "searching");
}

async function initialize(): Promise<void> {
  loadState = "loading";
  updateDataSettings();
  app.setAttribute("aria-busy", "true");
  try {
    const data = await storage.load();
    if (data) restore(data);
    loadState = "ready";
    dataView.announce("");
    render();
  } catch (error) {
    loadState = error instanceof InvalidSavedDataError ? "invalid" : "error";
    app.replaceChildren();
    const text = loadState === "invalid"
      ? "保存データの形式に対応していません。保存データの管理から初期化できます。"
      : "保存データを読み込めませんでした。";
    dataView.announce(text, { label: "読み込みを再試行", run: initialize });
  } finally {
    app.removeAttribute("aria-busy");
    updateDataSettings();
  }
}

function showSaveIssue(result: Exclude<SaveResult, "saved">, retry: () => Promise<void>): void {
  if (result === "conflict") {
    dataView.announce("別のサイドパネルで保存データが更新されました。この画面の変更は保存されていません。", {
      label: "保存済みの内容を開く",
      run() {
        if (window.confirm("この画面の未保存の変更を破棄しますか？")) window.location.reload();
      },
    });
  } else {
    dataView.announce("保存できませんでした。画面を閉じる前に再試行してください。", { label: "保存を再試行", run: retry });
  }
}

async function persist(): Promise<void> {
  const attempt = ++latestSave;
  const result = await storage.save(snapshot());
  if (attempt !== latestSave) return;
  if (result === "saved") dataView.announce("");
  else showSaveIssue(result, persist);
}

async function clearData(kind: "memories" | "all"): Promise<void> {
  if (resetting || search.state.status === "searching") return;

  const all = kind === "all";
  const prompt = all
    ? "買い物リスト、入力内容、進捗、キーワードの記憶をすべて削除しますか？"
    : "記憶した検索キーワードをすべて削除しますか？ 現在の買い物リストと進捗は保持されます。";
  if (!window.confirm(prompt)) return;

  resetting = true;
  app.inert = true;
  updateDataSettings();
  ++latestSave;
  const next = all ? emptyAppData() : { ...snapshot(), keywordMemories: {} };
  const result = await storage.save(next, all && loadState === "invalid");
  resetting = false;
  app.inert = false;

  if (result === "saved") {
    memories = next.keywordMemories;
    if (all) {
      restore(next);
      loadState = "ready";
      render("list-input");
    }
    dataView.announce(all ? "保存データを初期化しました。" : "キーワードの記憶を消去しました。");
  } else {
    showSaveIssue(result, () => clearData(kind));
  }
  updateDataSettings();
}

function setPrepareMessage(message: string): void {
  const status = document.getElementById("prepare-message");
  if (status) status.textContent = message;
}

function updateKeyword(id: string, keyword: string): void {
  const next = updateItems(session, editKeyword(session.items, id, keyword));
  if (next === session) return;
  session = next;
  void persist();
}

function commitKeyword(id: string, keyword: string): void {
  const item = session.items.find((entry) => entry.id === id);
  if (!item) return;

  const next = updateItems(session, editKeyword(session.items, id, keyword));
  const nextMemories = rememberKeyword(memories, item.name, keyword, new Date().toISOString());
  if (next === session && nextMemories === memories) return;
  session = next;
  memories = nextMemories;
  updateDataSettings();
  void persist();
}

function replaceSession(id: string, items: ShoppingItem[] = []): void {
  session = createSession(session.storeId, id, items);
  search = new SearchController(registry);
  itemDraft = "";
  itemFilter = "all";
}

function chooseStore(id: StoreId): void {
  const next = switchStore(session, id, supportedStoreIds);
  const focusId = session.phase === "shopping" ? "screen-title" : "store-select";
  navigate(next, false, focusId);
}

const prepareActions: PrepareActions = {
  setDraft(text) {
    draftText = text;
    setPrepareMessage("");
    void persist();
  },
  loadList() {
    const id = crypto.randomUUID();
    const items = parseShoppingList(draftText, id, memories);
    if (items.length === 0) {
      setPrepareMessage("読み込む品目を入力してください。");
      return;
    }
    if (session.items.length && !window.confirm("現在の買い物リストと進捗を破棄し、入力した内容で置き換えますか？")) return;

    replaceSession(id, items);
    void persist();
    render(items[0].id);
  },
  setItemDraft(text) {
    itemDraft = text;
    void persist();
  },
  addItem() {
    const items = addItem(session.items, itemDraft, crypto.randomUUID(), memories);
    if (items === session.items) return;

    session = updateItems(session, items);
    itemDraft = "";
    void persist();
    render("new-item");
  },
  editKeyword: updateKeyword,
  commitKeyword,
  moveItem(id, direction) {
    session = updateItems(session, moveItem(session.items, id, direction));
    void persist();
    render(id);
  },
  removeItem(id) {
    const index = session.items.findIndex((item) => item.id === id);
    if (index < 0) return;

    session = deleteItem(session, id);
    void persist();
    const nearby = session.items[index] ?? session.items.at(-1);
    render(nearby?.id ?? "new-item");
  },
  start() {
    if (registry.get(session.storeId)) navigate(startShopping(session));
  },
  canStart: () => Boolean(registry.get(session.storeId)) && canStartShopping(session.items),
  switchStore: chooseStore,
};

const shoppingActions: ShoppingActions = {
  editKeyword: updateKeyword,
  commitKeyword,
  search: () => void searchActive(),
  select: (id) => navigate(selectItem(session, id), true),
  mark: (status) => navigate(markActiveItem(session, status)),
  reopen: (id) => navigate(reopenItem(session, id), false, "item-filter"),
  editList: () => navigate(prepareList(session)),
  showResults: () => navigate(showResults(session)),
  switchStore: chooseStore,
  setFilter: (filter) => { itemFilter = filter; },
  newList() {
    if (!window.confirm("現在の買い物リストと進捗を破棄し、新しい買い物を始めますか？")) return;

    draftText = "";
    replaceSession(crypto.randomUUID());
    void persist();
    render("list-input");
  },
};

function render(focusId?: string): void {
  const screen = session.phase === "prepare"
    ? renderPrepare({ stores, storeId: session.storeId, items: session.items, draftText, itemDraft }, prepareActions)
    : renderShopping(session, stores, itemFilter, shoppingActions);
  app.replaceChildren(screen);
  renderSearchFeedback(app, search.state);
  if (focusId) document.getElementById(focusId)?.focus();
}

function navigate(next: ShoppingSession, searchSelection = false, focusId = "screen-title"): void {
  if (search.state.status === "searching" || next === session) return;

  const shouldSearch = next.phase === "shopping" &&
    (searchSelection || next.activeItemId !== session.activeItemId || next.storeId !== session.storeId);
  session = next;
  void persist();
  if (shouldSearch) {
    void searchActive(true);
  } else {
    render(focusId);
  }
}

async function searchActive(redraw = false): Promise<void> {
  const active = getActiveItem(session);
  if (!active || search.state.status === "searching") return;

  const focused = redraw ? null : document.activeElement;
  const run = search.search(session.storeId, active.searchKeyword);
  updateDataSettings();
  if (redraw) {
    render("screen-title");
  } else {
    renderSearchFeedback(app, search.state);
  }
  await run;
  renderSearchFeedback(app, search.state);
  updateDataSettings();
  if (document.activeElement === document.body && focused instanceof HTMLElement && app.contains(focused)) {
    focused.focus({ preventScroll: true });
  }
}

void initialize();
