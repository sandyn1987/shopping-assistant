import { describe, expect, it, vi } from "vitest";
import { GreenBeansAdapter } from "../../../src/adapters/greenBeans";
import { editKeyword } from "../../../src/core/listManager";
import { formatShoppingList, parseShoppingList } from "../../../src/core/listParser";
import { getCompletedByStore, markActiveItem, reopenItem, startShopping, switchStore, updateItems } from "../../../src/core/sessionManager";
import { createAutoSave } from "../src/autoSave";
import { StorageConflict } from "../src/indexedDb";
import { openAfterSave } from "../src/navigation";
import { newShoppingData, rememberEditedKeyword, restoreShoppingData } from "../src/shoppingData";
import { createPwaStoreRegistry, storeHomeUrl, supportedStoreIds } from "../src/stores";

describe("PWAの買い物データ", () => {
  it("入力原文、編集したキーワード、追加済みと現在の品目を検証する", () => {
    const data = newShoppingData("list");
    const draftText = "牛乳 1L：2本\r\n卵\r\n木綿豆腐";
    const items = parseShoppingList(draftText, "items");
    expect(items[0]).toMatchObject({ name: "牛乳 1L：2本", searchKeyword: "牛乳 1L" });
    const edited = editKeyword(items, items[1].id, "たまご");
    const session = markActiveItem(startShopping(updateItems(data.session, edited)), "completed");
    const saved = structuredClone({ ...data, draftText, itemDraft: "食パン", session });

    expect(restoreShoppingData(saved)).toEqual(saved);
    expect(saved.session.activeItemId).toBe(items[1].id);
    expect(saved.session.items[0]).toMatchObject({ status: "completed", completedStoreId: "green" });
    expect(saved.session.items[1].searchKeyword).toBe("たまご");
  });

  it("未対応バージョンや無効な現在品目のデータを拒否する", () => {
    const data = newShoppingData("list");
    expect(restoreShoppingData({ ...data, version: 3 })).toBeNull();
    expect(restoreShoppingData({ ...data, session: { ...data.session, phase: "shopping", activeItemId: "missing" } })).toBeNull();
    expect(restoreShoppingData({ ...data, session: { ...data.session, storeId: "unsupported" } })).toBeNull();
    expect(restoreShoppingData({ ...data, keywordMemories: { milk: { searchKeyword: "" } } })).toBeNull();
  });

  it("Ver.0.2の下書きと進捗を維持し、記憶だけを空から始める", () => {
    const data = newShoppingData("list");
    const draftText = "牛乳\n卵";
    const items = parseShoppingList(draftText, "items");
    const session = markActiveItem(startShopping(updateItems(data.session, items)), "completed");
    expect(restoreShoppingData({ version: 1, draftText, itemDraft: "食パン", session })).toEqual({
      ...data, version: 2, draftText, itemDraft: "食パン", session,
    });
  });
});

describe("買い物リストのテキスト共有", () => {
  it("元の品目名・数量欄・順序・重複を保ち、別のリストとして読み込める", () => {
    const items = parseShoppingList("牛乳 1L：2本\n卵\n牛乳 1L：2本", "items");
    const edited = editKeyword(items, items[0].id, "低脂肪乳");
    const data = newShoppingData("list");
    const session = markActiveItem(startShopping(updateItems(data.session, edited)), "completed");
    const text = formatShoppingList(session.items);

    expect(text).toBe("牛乳 1L：2本\n卵\n牛乳 1L：2本");
    expect(parseShoppingList(text, "received")).toMatchObject([
      { name: "牛乳 1L：2本", searchKeyword: "牛乳 1L", status: "pending" },
      { name: "卵", searchKeyword: "卵", status: "pending" },
      { name: "牛乳 1L：2本", searchKeyword: "牛乳 1L", status: "pending" },
    ]);
  });

  it("品目がない場合は空のテキストを返す", () => {
    expect(formatShoppingList([])).toBe("");
  });
});

describe("サービス切り替え", () => {
  it("楽天マートで検索し、対応するトップURLを返す", async () => {
    const navigate = vi.fn(async (_url: URL) => {});
    const registry = createPwaStoreRegistry(navigate);
    expect(registry.list().map(({ id }) => id)).toEqual(["green", "rakuten", "ok"]);
    await registry.get("rakuten")?.search("牛乳 & 卵");
    expect(navigate).toHaveBeenCalledTimes(1);
    const url = navigate.mock.calls[0][0];
    expect(url.origin + url.pathname).toBe("https://sm.rakuten.co.jp/search");
    expect(url.searchParams.get("keyword")).toBe("牛乳 & 卵");
    expect(storeHomeUrl("rakuten")).toBe("https://sm.rakuten.co.jp/");
    expect(storeHomeUrl("unsupported")).toBeUndefined();
  });

  it("オーケーネットスーパーで検索し、対応するトップURLを返す", async () => {
    const navigate = vi.fn(async (_url: URL) => {});
    const registry = createPwaStoreRegistry(navigate);
    await registry.get("ok")?.search("牛乳 + 1L & 無糖");
    expect(navigate).toHaveBeenCalledTimes(1);
    const url = navigate.mock.calls[0][0];
    expect(url.origin + url.pathname).toBe("https://ok-netsuper.com/product-list");
    expect([...url.searchParams.entries()]).toEqual([["query", "牛乳 + 1L & 無糖"]]);
    expect(storeHomeUrl("ok")).toBe("https://ok-netsuper.com/");
  });

  it("3サービスで品目・進捗・キーワード記憶を維持し、追加先を復元する", () => {
    const data = newShoppingData("session");
    const items = parseShoppingList("牛乳\n卵\n木綿豆腐", "items");
    const edited = editKeyword(items, items[0].id, "低脂肪乳");
    const prepared = { ...data, session: updateItems(data.session, edited) };
    const remembered = rememberEditedKeyword(prepared, items[0].id, items[0].searchKeyword, "2026-12-11T00:00:00Z");
    const first = markActiveItem(startShopping(remembered.session), "completed");
    const switched = switchStore(first, "rakuten", supportedStoreIds);
    expect(switched.items).toBe(first.items);
    expect(switched.activeItemId).toBe(items[1].id);
    expect(switchStore(switched, "unsupported", supportedStoreIds)).toBe(switched);

    const second = markActiveItem(switched, "completed");
    const ok = switchStore(second, "ok", supportedStoreIds);
    expect(ok.items).toBe(second.items);
    expect(ok.activeItemId).toBe(items[2].id);
    const finished = markActiveItem(ok, "completed");
    const saved = { ...remembered, session: finished };
    expect(restoreShoppingData(structuredClone(saved))).toEqual(saved);
    expect(finished.items.map((item) => item.completedStoreId)).toEqual(["green", "rakuten", "ok"]);
    expect(getCompletedByStore(finished)).toEqual(new Map([["green", 1], ["rakuten", 1], ["ok", 1]]));
    expect(getCompletedByStore(reopenItem(finished, items[2].id))).toEqual(new Map([["green", 1], ["rakuten", 1]]));
  });
});

describe("検索キーワードの記憶", () => {
  const updatedAt = "2026-12-10T00:00:00.000Z";

  it("同じ正規化名を再利用し、容量が異なる品目とは区別する", () => {
    const data = newShoppingData("list");
    const items = parseShoppingList("牛乳　１Ｌ：２本", "items");
    const [item] = items;
    const edited = editKeyword(items, item.id, " 低脂肪乳 1L ");
    const updated = { ...data, session: updateItems(data.session, edited) };
    const remembered = rememberEditedKeyword(updated, item.id, item.searchKeyword, updatedAt);
    const restored = restoreShoppingData(structuredClone(remembered));
    expect(restored).toEqual(remembered);

    const newData = newShoppingData("next", restored?.keywordMemories);
    const next = parseShoppingList("牛乳 1L：3本\n牛乳 500mL：2本", "other", newData.keywordMemories);
    expect(next.map((entry) => entry.searchKeyword)).toEqual(["低脂肪乳 1L", "牛乳 500mL"]);
  });

  it("変更前と同じ値や空白の編集確定では記憶を更新しない", () => {
    const data = newShoppingData("list");
    const items = parseShoppingList("牛乳", "items");
    const [item] = items;
    const unchanged = { ...data, session: updateItems(data.session, items) };
    expect(rememberEditedKeyword(unchanged, item.id, item.searchKeyword, updatedAt)).toBe(unchanged);
    const blank = { ...data, session: updateItems(data.session, editKeyword(items, item.id, " ")) };
    expect(rememberEditedKeyword(blank, item.id, item.searchKeyword, updatedAt)).toBe(blank);
  });
});

describe("自動保存", () => {
  it("保存を直列化し、処理中の編集は最新の状態を続けて保存する", async () => {
    const initial = newShoppingData("list");
    const latest = { ...initial, draftText: "牛乳\n卵" };
    let finishFirst!: (revision: number) => void;
    const first = new Promise<number>((resolve) => { finishFirst = resolve; });
    const write = vi.fn()
      .mockReturnValueOnce(first)
      .mockResolvedValueOnce(6);
    const report = vi.fn();
    const save = createAutoSave({ read: async () => null, write }, 4, report);

    const firstSave = save(initial);
    await Promise.resolve();
    save({ ...initial, draftText: "牛乳" });
    const latestSave = save(latest);
    expect(write).toHaveBeenCalledExactlyOnceWith(initial, 4);
    finishFirst(5);
    expect(await firstSave).toBe(true);
    expect(await latestSave).toBe(true);
    expect(report).toHaveBeenLastCalledWith("saved");
    expect(write.mock.calls).toEqual([[initial, 4], [latest, 5]]);
  });

  it("保存失敗後は同じリビジョンから再試行できる", async () => {
    const data = newShoppingData("list");
    const write = vi.fn()
      .mockRejectedValueOnce(new Error("Storage unavailable"))
      .mockResolvedValueOnce(1);
    const report = vi.fn();
    const save = createAutoSave({ read: async () => null, write }, 0, report);

    expect(await save(data)).toBe(false);
    expect(report).toHaveBeenLastCalledWith("failed");
    expect(await save(data)).toBe(true);
    expect(report).toHaveBeenLastCalledWith("saved");
    expect(write.mock.calls).toEqual([[data, 0], [data, 0]]);
  });

  it("競合を報告して古い画面からの上書きを止める", async () => {
    const write = vi.fn().mockRejectedValueOnce(new StorageConflict());
    const report = vi.fn();
    const save = createAutoSave({ read: async () => null, write }, 2, report);

    expect(await save(newShoppingData("list"))).toBe(false);
    expect(report).toHaveBeenLastCalledWith("conflict");
    expect(await save(newShoppingData("other"))).toBe(false);
    expect(write).toHaveBeenCalledTimes(1);
  });
});

describe("Green Beansへの遷移", () => {
  it("進捗と次の品目を保存してから、検索URLを開く", async () => {
    const data = newShoppingData("list");
    const items = parseShoppingList("牛乳\n卵 & チーズ", "items");
    const updated = { ...data, session: markActiveItem(startShopping(updateItems(data.session, items)), "completed") };
    let finish!: (revision: number) => void;
    const write = vi.fn(() => new Promise<number>((resolve) => { finish = resolve; }));
    const save = createAutoSave({ read: async () => null, write }, 3, vi.fn());
    const navigate = vi.fn(async (_url: URL) => {});
    const adapter = new GreenBeansAdapter(navigate);

    const result = openAfterSave(() => save(updated), async () => {
      await adapter.search(items[1].searchKeyword);
      return true;
    });
    await Promise.resolve();
    expect(write).toHaveBeenCalledExactlyOnceWith(updated, 3);
    expect(updated.session.activeItemId).toBe(items[1].id);
    expect(updated.session.items[0].status).toBe("completed");
    expect(navigate).not.toHaveBeenCalled();
    finish(4);
    expect(await result).toBe("requested");
    const target = navigate.mock.calls[0][0];
    expect(target.origin + target.pathname).toBe("https://greenbeans.com/products/search");
    expect(target.searchParams.get("q")).toBe("卵 & チーズ");
  });

  it("保存失敗・競合・保存機能の利用不可では遷移しない", async () => {
    const open = vi.fn(() => true);
    expect(await openAfterSave(() => undefined, open)).toBe("not-saved");
    expect(await openAfterSave(async () => false, open)).toBe("not-saved");
    expect(await openAfterSave(async () => { throw new Error("Save failed"); }, open)).toBe("not-saved");
    expect(open).not.toHaveBeenCalled();
  });

  it("ブラウザが遷移を拒否した場合は失敗を返す", async () => {
    const save = async () => true;
    expect(await openAfterSave(save, () => false)).toBe("rejected");
    expect(await openAfterSave(save, () => { throw new Error("Navigation rejected"); })).toBe("rejected");
  });
});
