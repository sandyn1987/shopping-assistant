import type { StoreAdapter } from "./storeAdapter";

export class OkStoreAdapter implements StoreAdapter {
  readonly id = "ok";
  readonly name = "オーケーネットスーパー";

  constructor(private readonly navigate: (url: URL) => Promise<void>) {}

  search(keyword: string): Promise<void> {
    const url = new URL("https://ok-netsuper.com/product-list");
    url.searchParams.set("query", keyword);
    return this.navigate(url);
  }
}
