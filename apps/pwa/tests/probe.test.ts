import { describe, expect, it, vi } from "vitest";
import { createSearchLauncher, searchUrl } from "../src/search";
import { appendLog, chooseItem, completeAndAdvance, initialState, isSearchMode, maxLogs, sampleItems } from "../src/state";
import type { LogEntry } from "../src/state";
import { loadState, saveState } from "../src/storage";

function makeTab() {
  return { closed: false, name: "", opener: {} as unknown, location: { replace: vi.fn() } };
}

describe("search probe", () => {
  it("uses the PC search URL with trimmed Japanese text and correct escaping", () => {
    const url = searchUrl("　牛乳 1L + 無糖 & #1　");
    expect(url?.origin).toBe("https://greenbeans.com");
    expect(url?.pathname).toBe("/products/search");
    expect([...url!.searchParams.entries()]).toEqual([["q", "牛乳 1L + 無糖 & #1"]]);
    expect(url?.hash).toBe("");
    expect(url?.href).toContain("%E7%89%9B%E4%B9%B3");
    expect(searchUrl(" 　\t")).toBeNull();
  });

  it("switches between same-page, new and fixed-name requests with a detached opener", () => {
    const first = makeTab();
    const named = makeTab();
    const browser = { location: { assign: vi.fn() }, open: vi.fn().mockReturnValueOnce(first).mockReturnValueOnce(named) };
    named.location.replace.mockImplementation(() => { expect(named.opener).toBeNull(); });
    first.location.replace.mockImplementation(() => { expect(first.opener).toBeNull(); });
    const launch = createSearchLauncher(browser);
    const url = searchUrl("牛乳")!;
    const secondUrl = searchUrl("卵")!;
    expect(launch(url, "same").accepted).toBe(true);
    expect(browser.location.assign).toHaveBeenCalledExactlyOnceWith(url.href);
    expect(launch(url, "new").accepted).toBe(true);
    expect(launch(url, "named").accepted).toBe(true);
    expect(launch(secondUrl, "named").accepted).toBe(true);
    expect(browser.open.mock.calls).toEqual([["", "_blank"], ["", "shopping-assistant-pwa-green-beans"]]);
    expect(named.location.replace).toHaveBeenLastCalledWith(secondUrl.href);
    expect(isSearchMode("invalid")).toBe(false);
  });

  it("handles blocked popups, closed named tabs and unseverable openers", () => {
    const closed = makeTab();
    const unseverable = Object.defineProperty(makeTab(), "opener", { value: {}, writable: false });
    const browser = { location: { assign: vi.fn() }, open: vi.fn().mockReturnValueOnce(null).mockReturnValueOnce(closed).mockReturnValueOnce(unseverable) };
    const launch = createSearchLauncher(browser);
    const url = searchUrl("牛乳")!;
    expect(launch(url, "new").accepted).toBe(false);
    expect(launch(url, "named").accepted).toBe(true);
    closed.closed = true;
    expect(launch(url, "named").accepted).toBe(false);
    expect(browser.open.mock.calls.at(-1)).toEqual(["", "shopping-assistant-pwa-green-beans"]);
    expect(unseverable.location.replace).not.toHaveBeenCalled();
  });

  it("opens another detached tab when navigation of the retained named tab is denied", () => {
    const original = makeTab();
    const replacement = makeTab();
    const browser = { location: { assign: vi.fn() }, open: vi.fn().mockReturnValueOnce(original).mockReturnValueOnce(replacement) };
    const launch = createSearchLauncher(browser);
    expect(launch(searchUrl("牛乳")!, "named").accepted).toBe(true);
    original.location.replace.mockImplementationOnce(() => { throw new Error("cross-origin navigation denied"); });
    const result = launch(searchUrl("卵")!, "named");
    expect(result.accepted).toBe(true);
    expect(result.result).toContain("再利用できなかった");
    expect(replacement.opener).toBeNull();
    expect(replacement.name).toBe("shopping-assistant-pwa-green-beans");
    expect(replacement.location.replace).toHaveBeenCalledExactlyOnceWith(searchUrl("卵")!.href);
  });
});

describe("sample state and logs", () => {
  it("selects items, advances past completed items, wraps and ends without starting another search", () => {
    let state = chooseItem(initialState(), 3);
    expect(state.keyword).toBe("木綿豆腐");
    state = completeAndAdvance(state);
    expect(state).toMatchObject({ completed: [3], current: 4, keyword: "食パン" });
    state = completeAndAdvance(state);
    expect(state.current).toBe(0);
    for (let index = 0; index < 3; index += 1) state = completeAndAdvance(state);
    expect(state.completed).toHaveLength(sampleItems.length);
    expect(state).toMatchObject({ current: null, keyword: "" });
    expect(completeAndAdvance(state)).toBe(state);
  });

  it("restores the entered keyword, mode, progress and detailed operation log", () => {
    let stored: string | null = null;
    const storage = { getItem: () => stored, setItem: (_key: string, value: string) => { stored = value; } };
    const event: LogEntry = { at: "2026-12-10T01:00:00Z", kind: "検索", result: "起動を呼び出しました", keyword: "商品", mode: "named", url: "https://greenbeans.com/products/search?q=%E5%95%86%E5%93%81" };
    const state = appendLog({ ...completeAndAdvance(initialState()), keyword: "商品", mode: "named" }, event);
    expect(saveState(storage, state)).toBe(true);
    expect(loadState(storage)).toEqual({ state, result: "端末のデータを復元しました" });
  });

  it.each(["{", "[]", JSON.stringify({ ...initialState(), current: 99 }), JSON.stringify({ ...initialState(), completed: [1, 1] })])(
    "restores safe defaults for invalid data %s", (stored) => {
      const result = loadState({ getItem: () => stored, setItem: vi.fn() });
      expect(result.state).toEqual(initialState());
      expect(result.result).toContain("破損");
    },
  );

  it("handles unavailable storage and bounds the operation log", () => {
    const denied = () => { throw new Error("storage blocked"); };
    const storage = { getItem: denied, setItem: denied };
    expect(loadState(storage).result).toContain("読み込めません");
    expect(saveState(storage, initialState())).toBe(false);
    const state = Array.from({ length: maxLogs + 2 }, (_, n) => n).reduce((current, n) =>
      appendLog(current, { at: new Date(n).toISOString(), kind: "復帰", result: `${n}` }), initialState());
    expect(state.logs).toHaveLength(maxLogs);
    expect(state.logs[0].result).toBe("2");
  });
});
