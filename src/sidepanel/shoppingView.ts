import type { SearchState } from "../core/searchController";
import { getActiveItem, getCompletedByStore, getPreviousItem, getProgress } from "../core/sessionManager";
import type { ItemStatus, ShoppingItem, ShoppingSession, StoreId } from "../core/types";
import { button, element, heading, inputField, keywordInput } from "./dom";
import { storeSelect } from "./storeSelect";
import type { StoreOption } from "./storeSelect";

export interface ShoppingActions {
  editKeyword(id: string, keyword: string): void;
  commitKeyword(id: string, keyword: string): void;
  search(): void;
  select(id: string): void;
  mark(status: "completed" | "skipped"): void;
  reopen(id: string): void;
  editList(): void;
  showResults(): void;
  newList(): void;
  switchStore(id: StoreId): void;
  setFilter(filter: ItemFilter): void;
}

export type ItemFilter = "all" | ItemStatus;

const itemFilters: readonly [ItemFilter, string][] = [
  ["all", "すべて"], ["pending", "未処理"], ["completed", "追加済み"], ["skipped", "保留"],
];

const statusLabels: Record<ItemStatus, string> = {
  pending: "未処理",
  completed: "✓ 追加済み",
  skipped: "保留",
};

const searchErrors = {
  "empty-keyword": "検索キーワードを入力してください。",
  "unsupported-store": "利用できる検索サービスがありません。",
  "adapter-failed": "検索ページを開けませんでした。再検索してください。",
};

type SearchControl = HTMLButtonElement | HTMLInputElement | HTMLSelectElement;

function lockDuringSearch<T extends SearchControl>(node: T): T {
  if (!node.disabled) node.dataset.searchLock = "";
  return node;
}

export function renderSearchFeedback(root: HTMLElement, state: SearchState): void {
  const busy = state.status === "searching";
  root.querySelectorAll<SearchControl>("[data-search-lock]").forEach((node) => {
    node.disabled = busy;
  });
  const status = root.querySelector<HTMLElement>("#search-status");
  const lastKeyword = root.querySelector<HTMLElement>("#last-keyword");
  if (!status || !lastKeyword) return;

  const labels = { idle: "検索待ち", searching: "検索ページを開いています…", success: "検索ページを開きました。" };
  status.textContent = state.status === "error" ? searchErrors[state.error] : labels[state.status];
  status.classList.toggle("is-error", state.status === "error");
  lastKeyword.textContent = state.lastKeyword ?? "なし";
}

function renderCurrent(item: ShoppingItem, previous: ShoppingItem | undefined, actions: ShoppingActions): HTMLElement {
  const card = element("section", "card current-card");
  const name = element("h2", `current-name ${item.status}`, item.name);
  const title = element("div", "section-heading");
  title.append(element("p", "section-label", "現在の検索対象"), element("span", `badge ${item.status}`, statusLabels[item.status]));

  const keyword = lockDuringSearch(keywordInput(item.searchKeyword,
    (value) => actions.editKeyword(item.id, value),
    (value) => actions.commitKeyword(item.id, value),
  ));
  const form = element("form", "search-form");
  const search = lockDuringSearch(element("button", "", "再検索"));
  search.type = "submit";
  form.append(inputField("検索キーワード", keyword), search);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    actions.search();
  });

  const status = element("p", "search-status");
  status.id = "search-status";
  status.setAttribute("role", "status");
  const lastKeyword = element("dd");
  lastKeyword.id = "last-keyword";
  const details = element("dl", "search-details");
  details.append(element("dt", "", "最後に検索したキーワード"), lastKeyword);

  const controls = element("div", "shopping-actions");
  const previousButton = button("← 前へ", () => {
    if (previous) actions.select(previous.id);
  });
  previousButton.disabled = !previous;
  controls.append(
    lockDuringSearch(button("✓ 追加済み・次へ", () => actions.mark("completed"), "primary complete-action")),
    lockDuringSearch(previousButton),
    lockDuringSearch(button("保留・次へ", () => actions.mark("skipped"))),
  );
  card.append(title, name, form, status, controls, details);
  return card;
}

function renderResults(session: ShoppingSession, actions: ShoppingActions): HTMLElement {
  const result = element("section", "card result-card");
  const { total, completed, skipped } = getProgress(session);
  const title = skipped ? "保留の品目があります" : "すべて追加済みです";
  const counts = element("dl", "result-counts");
  for (const [label, count] of [["全品目", total], ["追加済み", completed], ["保留", skipped]] as const) {
    const entry = element("div");
    entry.append(element("dt", "", label), element("dd", "", `${count}件`));
    counts.append(entry);
  }
  result.append(element("p", "section-label", "買い物結果"), element("h2", "result-title", title), counts);
  if (skipped) {
    const deferred = element("ul", "item-list deferred-list");
    for (const item of session.items.filter((entry) => entry.status === "skipped")) {
      const row = element("li", "item-row");
      const search = button("再検索", () => actions.select(item.id));
      search.setAttribute("aria-label", `${item.name}を再検索`);
      row.append(element("span", "item-name", item.name), search);
      deferred.append(row);
    }
    result.append(element("h3", "section-title", "保留品目"), deferred);
  }
  result.append(button("新しい買い物を開始", actions.newList, "primary full-width"));
  return result;
}

export function renderShopping(
  session: ShoppingSession,
  stores: readonly StoreOption[],
  filter: ItemFilter,
  actions: ShoppingActions,
): DocumentFragment {
  const screen = document.createDocumentFragment();
  const { total, completed, skipped } = getProgress(session);
  const header = element("section", "card progress-card");
  const selector = lockDuringSearch(storeSelect(stores, session.storeId, actions.switchStore));
  const service = inputField("利用サービス", selector);
  const labels = element("div", "progress-labels");
  labels.append(element("span", "", `追加済み ${completed} / ${total}件`), element("span", "", `保留 ${skipped}件`));
  const bar = element("progress");
  bar.max = total || 1;
  bar.value = completed;
  bar.setAttribute("aria-label", "追加済みの進捗");
  const storeName = (id: StoreId): string => stores.find((store) => store.id === id)?.name ?? id;
  const storeCounts = getCompletedByStore(session);
  const countStoreIds = new Set([...stores.filter((store) => store.available).map((store) => store.id), ...storeCounts.keys()]);
  const counts = element("ul", "store-counts");
  counts.setAttribute("aria-label", "サービス別の追加済み品目数");
  for (const id of countStoreIds) {
    counts.append(element("li", "", `${storeName(id)} ${storeCounts.get(id) ?? 0}件`));
  }
  header.append(service, labels, bar, counts);
  screen.append(heading("買い物を進める"), header);

  const active = getActiveItem(session);
  if (session.phase === "finished") {
    screen.append(renderResults(session, actions));
  } else if (active) {
    screen.append(renderCurrent(active, getPreviousItem(session), actions));
    if (completed + skipped === total) {
      screen.append(lockDuringSearch(button("買い物結果に戻る", actions.showResults, "full-width")));
    }
  }

  screen.append(renderItemList(session, filter, storeName, actions));
  return screen;
}

function renderItemList(
  session: ShoppingSession,
  filter: ItemFilter,
  storeName: (id: StoreId) => string,
  actions: ShoppingActions,
): HTMLElement {
  const allItems = element("section", "card");
  const listHeader = element("div", "section-heading");
  listHeader.append(element("h2", "section-title", "買い物リスト"), lockDuringSearch(button("リスト編集", actions.editList)));

  const filterControl = element("select");
  filterControl.id = "item-filter";
  for (const [value, label] of itemFilters) {
    const option = element("option", "", label);
    option.value = value;
    filterControl.append(option);
  }
  filterControl.value = filter;
  const shown = element("p", "count");
  shown.setAttribute("role", "status");
  const list = element("ul", "item-list");
  const rows = session.items.map((item) => {
    const current = item.id === session.activeItemId;
    const row = element("li", `item-row${current ? " active-row" : ""}`);
    const details = element("div", "item-details");
    details.append(element("span", `item-name ${item.status}`, item.name));
    const state = element("div", "item-state");
    state.append(element("span", `badge ${item.status}`, statusLabels[item.status]));
    if (item.completedStoreId !== null) {
      state.append(element("span", "completed-store", storeName(item.completedStoreId)));
    }
    if (current) {
      row.setAttribute("aria-current", "true");
      state.append(element("span", "current-label", "検索対象"));
    }
    details.append(state);
    const controls = element("div", "item-actions");
    const find = lockDuringSearch(button("検索", () => actions.select(item.id)));
    find.setAttribute("aria-label", `${item.name}を検索`);
    controls.append(find);
    if (item.status !== "pending") {
      const reopen = lockDuringSearch(button("未処理に戻す", () => actions.reopen(item.id)));
      reopen.setAttribute("aria-label", `${item.name}を未処理に戻す`);
      controls.append(reopen);
    }
    row.append(details, controls);
    list.append(row);
    return { row, status: item.status };
  });

  const empty = element("p", "empty-list", "該当する品目がありません。");
  function applyFilter(value: ItemFilter): void {
    let visible = 0;
    for (const { row, status } of rows) {
      row.hidden = value !== "all" && value !== status;
      if (!row.hidden) visible += 1;
    }
    shown.textContent = `${visible} / ${rows.length}件を表示`;
    empty.hidden = visible !== 0;
  }
  filterControl.addEventListener("change", () => {
    const selected = itemFilters.find(([value]) => value === filterControl.value);
    if (!selected) return;
    actions.setFilter(selected[0]);
    applyFilter(selected[0]);
  });
  applyFilter(filter);
  allItems.append(listHeader, inputField("品目の状態で絞り込む", filterControl), shown, list, empty);
  return allItems;
}
