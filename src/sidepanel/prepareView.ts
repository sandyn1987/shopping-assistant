import type { ShoppingItem, StoreId } from "../core/types";
import { button, element, heading, inputField, keywordInput } from "./dom";
import { storeSelect } from "./storeSelect";
import type { StoreOption } from "./storeSelect";

export interface PrepareActions {
  setDraft(text: string): void;
  loadList(): void;
  setItemDraft(text: string): void;
  addItem(): void;
  editKeyword(id: string, keyword: string): void;
  commitKeyword(id: string, keyword: string): void;
  moveItem(id: string, direction: -1 | 1): void;
  removeItem(id: string): void;
  start(): void;
  canStart(): boolean;
  switchStore(id: StoreId): void;
}

interface PrepareView {
  stores: readonly StoreOption[];
  storeId: StoreId;
  draftText: string;
  itemDraft: string;
  items: ShoppingItem[];
}

export function renderPrepare(view: PrepareView, actions: PrepareActions): DocumentFragment {
  const screen = document.createDocumentFragment();
  const service = element("section", "card");
  service.append(inputField("利用サービス", storeSelect(view.stores, view.storeId, actions.switchStore)));

  const importCard = element("section", "card");
  const textarea = element("textarea");
  textarea.id = "list-input";
  textarea.rows = 4;
  textarea.value = view.draftText;
  textarea.placeholder = "牛乳 1L：2本\n卵 10個\n木綿豆腐";
  textarea.addEventListener("input", () => actions.setDraft(textarea.value));
  const importStatus = element("p", "feedback");
  importStatus.id = "prepare-message";
  importStatus.setAttribute("role", "alert");
  importCard.append(
    element("h2", "section-title", "まとめて入力"),
    inputField("買うものを1行に1品目ずつ入力", textarea),
    button("リスト読み込み", actions.loadList),
    importStatus,
  );

  const listCard = element("section", "card");
  const listHeader = element("div", "section-heading");
  listHeader.append(element("h2", "section-title", "買い物リスト"), element("span", "count", `${view.items.length}件`));
  const list = element("ul", "item-list");
  const start = button("買い物を開始", actions.start, "primary full-width");
  const startHint = element("p", "hint");
  startHint.id = "start-hint";
  start.setAttribute("aria-describedby", startHint.id);
  const supported = view.stores.some((store) => store.id === view.storeId && store.available);
  const updateStart = (hasItems: boolean, available: boolean): void => {
    start.disabled = !available;
    const message = supported ? "開始するにはすべての検索キーワードを入力してください。" : "利用できるサービスを選択してください。";
    startHint.textContent = hasItems && !available ? message : "";
  };
  updateStart(view.items.length > 0, actions.canStart());

  for (const [index, item] of view.items.entries()) {
    const row = element("li", "editable-item");
    const title = element("div", "item-heading");
    const moveUp = button("↑", () => actions.moveItem(item.id, -1));
    const moveDown = button("↓", () => actions.moveItem(item.id, 1));
    const remove = button("削除", () => actions.removeItem(item.id), "danger-quiet");
    moveUp.setAttribute("aria-label", `${item.name}を上へ移動`);
    moveDown.setAttribute("aria-label", `${item.name}を下へ移動`);
    remove.setAttribute("aria-label", `${item.name}を削除`);
    moveUp.disabled = index === 0;
    moveDown.disabled = index === view.items.length - 1;
    const controls = element("div", "item-actions");
    controls.append(moveUp, moveDown, remove);
    title.append(element("span", "item-name", item.name), controls);

    const keyword = keywordInput(item.searchKeyword, (value) => {
      actions.editKeyword(item.id, value);
      updateStart(true, actions.canStart());
    }, (value) => actions.commitKeyword(item.id, value));
    keyword.id = item.id;
    row.append(title, inputField("検索キーワード", keyword));
    list.append(row);
  }

  const addForm = element("form", "add-form");
  const itemInput = element("input");
  itemInput.id = "new-item";
  itemInput.value = view.itemDraft;
  itemInput.placeholder = "バナナ";
  const addButton = element("button", "", "追加");
  addButton.type = "submit";
  addButton.disabled = !itemInput.value.trim();
  itemInput.addEventListener("input", () => {
    actions.setItemDraft(itemInput.value);
    addButton.disabled = !itemInput.value.trim();
  });
  addForm.addEventListener("submit", (event) => {
    event.preventDefault();
    actions.addItem();
  });
  addForm.append(inputField("品目を個別に追加", itemInput), addButton);

  listCard.append(listHeader, addForm, view.items.length ? list : element("p", "empty-list", "品目がありません。"));
  const footer = element("div", "prepare-footer");
  footer.append(start, startHint);
  screen.append(heading("買い物リストを準備"), service, importCard, listCard, footer);
  return screen;
}
