import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { parseShoppingList } from "../../../src/core/listParser";
import { createSession, markActiveItem, startShopping } from "../../../src/core/sessionManager";

const shopPath = "/shopping-assistant/";
const storeSearches = {
  green: { origin: "https://greenbeans.com", path: "/products/search", parameter: "q" },
  rakuten: { origin: "https://sm.rakuten.co.jp", path: "/search", parameter: "keyword" },
  ok: { origin: "https://ok-netsuper.com", path: "/product-list", parameter: "query" },
};

test.beforeEach(async ({ context }) => {
  await context.route(/^https:\/\/(?:greenbeans\.com|sm\.rakuten\.co\.jp|ok-netsuper\.com)\//, (route) =>
    route.fulfill({
      contentType: "text/html; charset=utf-8",
      body: '<!doctype html><meta charset="utf-8"><h1>テスト用の検索結果</h1>',
    }));
});

async function loadList(page: Page, source: string): Promise<void> {
  await page.goto(shopPath);
  await page.locator("#list-text").fill(source);
  await page.locator("#load-list").click();
}

async function expectSearch(page: Page, store: keyof typeof storeSearches, keyword: string): Promise<void> {
  const { origin, path, parameter } = storeSearches[store];
  await expect(page).toHaveURL((url) =>
    url.origin === origin && url.pathname === path && url.searchParams.get(parameter) === keyword);
  await expect(page.getByRole("heading", { name: "テスト用の検索結果" })).toBeVisible();
}

async function backToShopping(page: Page): Promise<void> {
  await page.goBack({ waitUntil: "commit" });
  await expect(page.locator("#current")).toBeVisible();
}

test("3サービスを切り替えて検索し、復帰後にキーワードと追加先を維持する", async ({ page }) => {
  await loadList(page, "牛乳 1L  2本\n卵 & チーズ　　６個\n木綿豆腐");
  await page.locator("#start-shopping").click();
  await expectSearch(page, "green", "牛乳 1L");
  await backToShopping(page);
  await expect(page.locator("#shopping-progress")).toHaveJSProperty("open", false);
  await expect(page.locator("#saved-keyword")).toHaveText("牛乳 1L");

  await page.locator("#edit-keyword").click();
  await page.locator("#item-keyword").fill("低脂肪乳 + 1L");
  await page.locator("#finish-keyword").click();
  await page.locator("#search").click();
  await expectSearch(page, "green", "低脂肪乳 + 1L");
  await backToShopping(page);
  await page.locator("#item-keyword").evaluate((field: HTMLInputElement) => {
    field.form?.reset();
    field.value = "";
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await expect(page.locator("#saved-keyword")).toHaveText("低脂肪乳 + 1L");
  await expect(page.locator("#search")).toBeEnabled();
  await page.locator("#edit-keyword").click();
  await expect(page.locator("#item-keyword")).toHaveValue("低脂肪乳 + 1L");
  await page.locator("#finish-keyword").click();

  await page.locator("#mark-completed").click();
  await expectSearch(page, "green", "卵 & チーズ");
  await backToShopping(page);
  await page.locator("#run-store").selectOption("rakuten");
  await expect(page).toHaveURL((url) => url.pathname === shopPath);
  await page.locator("#search").click();
  await expectSearch(page, "rakuten", "卵 & チーズ");
  await backToShopping(page);
  await page.locator("#mark-completed").click();
  await expectSearch(page, "rakuten", "木綿豆腐");
  await backToShopping(page);
  await page.locator("#run-store").selectOption("ok");
  await page.locator("#search").click();
  await expectSearch(page, "ok", "木綿豆腐");
  await backToShopping(page);
  await page.locator("#mark-completed").click();
  await expect(page.locator("#save-status")).toHaveText("端末に保存済み");
  await page.reload();
  await expect(page.locator("#results")).toBeVisible();
  await expect(page.locator("#shopping-progress")).toHaveJSProperty("open", true);
  await expect(page.locator("#run-store")).toHaveValue("ok");
  await expect(page.locator("#store-progress")).toHaveText("Green Beans 1件 ・ 楽天マート 1件 ・ オーケーネットスーパー 1件");
  await expect(page.locator("#run-items > li").nth(2)).toContainText("追加済み（オーケーネットスーパー）");
});

test("旧バージョンのデータを引き継ぎ、オフラインで編集して再開する", async ({ context, page }) => {
  const draftText = "牛乳\n卵";
  await page.goto(shopPath);
  await expect(page.locator("#prepare")).toBeVisible();
  const items = parseShoppingList(draftText, "legacy-items");
  const session = markActiveItem(startShopping(createSession("green", "legacy", items)), "completed");
  await page.evaluate((record) => new Promise<void>((resolve, reject) => {
    const request = indexedDB.open(`shopping-assistant-pwa:${location.pathname}`, 1);
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const database = request.result;
      const transaction = database.transaction("shopping", "readwrite");
      transaction.oncomplete = () => { database.close(); resolve(); };
      transaction.onabort = () => { database.close(); reject(transaction.error); };
      transaction.objectStore("shopping").put(record, "current");
    };
  }), { revision: 7, data: { version: 1, draftText, itemDraft: "", session } });

  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator("#save-status")).toHaveText("端末の買い物データを復元しました");
  await expect(page.locator("#connection-status")).toContainText("オフラインです");
  await expect(page.locator("#saved-keyword")).toHaveText("卵");
  await expect(page.locator("#search")).toBeDisabled();
  await page.locator("#edit-keyword").click();
  await page.locator("#item-keyword").fill("たまご");
  await page.locator("#finish-keyword").click();
  await page.locator("#mark-skipped").click();
  await expect(page.locator("#save-status")).toHaveText("端末に保存済み");
  await page.reload();
  await expect(page.locator("#progress-text")).toHaveText("追加済み 1 / 2 ・ 保留 1");
  await expect(page.locator("#memory-count")).toHaveText("記憶した品目 1 件");
  const cachedUrls = await page.evaluate(async () => {
    const cache = (await caches.keys()).find((name) => name.startsWith("shopping-assistant-pwa:"));
    return cache ? (await (await caches.open(cache)).keys()).map((request) => request.url) : [];
  });
  expect(cachedUrls).toContain(new URL("index.html", page.url()).href);
  expect(cachedUrls.every((url) => url.startsWith(page.url()))).toBe(true);
});

test("元の品目名を共有し、クリップボードが拒否された場合は手動コピーを案内する", async ({ page }) => {
  await loadList(page, "牛乳 1L：2本\n卵\n牛乳 1L：2本");
  await page.locator("#edit-items li:nth-child(2) button").first().click();
  await page.locator("#edit-keyword-1").fill("低脂肪乳");
  await page.locator("#list-share > summary").click();
  const source = "卵\n牛乳 1L：2本\n牛乳 1L：2本";
  await expect(page.locator("#share-text")).toHaveValue(source);
  await page.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: async (text: string) => { document.documentElement.dataset.copied = text; } },
    });
  });
  await page.locator("#copy-list").click();
  await expect(page.locator("html")).toHaveAttribute("data-copied", source);

  await page.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText: async () => { throw new DOMException("Denied", "NotAllowedError"); } },
    });
  });
  await page.locator("#copy-list").click();
  await expect(page.locator("#share-status")).toContainText("手動でコピー");
  await expect(page.locator("#share-text")).toBeFocused();
});

test("古いタブで保存に失敗した場合は検索を開かず、新しいリストを残す", async ({ context, page }) => {
  await loadList(page, "牛乳");
  await expect(page.locator("#save-status")).toHaveText("端末に保存済み");
  const stale = await context.newPage();
  await stale.goto(shopPath);
  await expect(stale.locator("#edit-keyword-0")).toHaveValue("牛乳");

  await page.locator("#item-text").fill("卵");
  await page.locator("#add-item").click();
  await expect(page.locator("#save-status")).toHaveText("端末に保存済み");
  await stale.locator("#start-shopping").click();
  await expect(stale.locator("#search-status")).toContainText("進捗を保存できなかった");
  await expect(stale).toHaveURL((url) => url.pathname === shopPath);
  await stale.reload();
  await expect(stale.locator("#edit-keyword-1")).toHaveValue("卵");
});
