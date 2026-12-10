import { describe, expect, it, vi } from "vitest";
import { editKeyword } from "../../../src/core/listManager";
import { parseShoppingList } from "../../../src/core/listParser";
import { markActiveItem, startShopping, updateItems } from "../../../src/core/sessionManager";
import { createAutoSave } from "../src/autoSave";
import { StorageConflict } from "../src/indexedDb";
import { isShoppingData, newShoppingData } from "../src/shoppingData";

describe("PWAの買い物データ", () => {
  it("入力原文、編集したキーワード、追加済みと現在の品目を検証する", () => {
    const data = newShoppingData("list");
    const draftText = "牛乳 1L：2本\r\n卵\r\n木綿豆腐";
    const items = parseShoppingList(draftText, "items");
    expect(items[0]).toMatchObject({ name: "牛乳 1L：2本", searchKeyword: "牛乳 1L" });
    const edited = editKeyword(items, items[1].id, "たまご");
    const session = markActiveItem(startShopping(updateItems(data.session, edited)), "completed");
    const saved = structuredClone({ ...data, draftText, itemDraft: "食パン", session });

    expect(isShoppingData(saved)).toBe(true);
    expect(saved.session.activeItemId).toBe(items[1].id);
    expect(saved.session.items[0]).toMatchObject({ status: "completed", completedStoreId: "green" });
    expect(saved.session.items[1].searchKeyword).toBe("たまご");
  });

  it("未対応バージョンや無効な現在品目のデータを拒否する", () => {
    const data = newShoppingData("list");
    expect(isShoppingData({ ...data, version: 2 })).toBe(false);
    expect(isShoppingData({ ...data, session: { ...data.session, phase: "shopping", activeItemId: "missing" } })).toBe(false);
    expect(isShoppingData({ ...data, session: { ...data.session, storeId: "rakuten" } })).toBe(false);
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

    save(initial);
    save({ ...initial, draftText: "牛乳" });
    save(latest);
    expect(write).toHaveBeenCalledExactlyOnceWith(initial, 4);
    finishFirst(5);
    await vi.waitFor(() => expect(report).toHaveBeenLastCalledWith("saved"));
    expect(write.mock.calls).toEqual([[initial, 4], [latest, 5]]);
  });

  it("保存失敗後は同じリビジョンから再試行できる", async () => {
    const data = newShoppingData("list");
    const write = vi.fn()
      .mockRejectedValueOnce(new Error("Storage unavailable"))
      .mockResolvedValueOnce(1);
    const report = vi.fn();
    const save = createAutoSave({ read: async () => null, write }, 0, report);

    save(data);
    await vi.waitFor(() => expect(report).toHaveBeenLastCalledWith("failed"));
    save(data);
    await vi.waitFor(() => expect(report).toHaveBeenLastCalledWith("saved"));
    expect(write.mock.calls).toEqual([[data, 0], [data, 0]]);
  });

  it("競合を報告して古い画面からの上書きを止める", async () => {
    const write = vi.fn().mockRejectedValueOnce(new StorageConflict());
    const report = vi.fn();
    const save = createAutoSave({ read: async () => null, write }, 2, report);

    save(newShoppingData("list"));
    await vi.waitFor(() => expect(report).toHaveBeenLastCalledWith("conflict"));
    save(newShoppingData("other"));
    expect(write).toHaveBeenCalledTimes(1);
  });
});
