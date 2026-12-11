import type { StoreAdapter } from "./storeAdapter";

export const okStoreHomeUrl = "https://ok-netsuper.com/";

export class OkStoreAdapter implements StoreAdapter {
  readonly id = "ok";
  readonly name = "オーケーネットスーパー";

  constructor(private readonly navigate: (url: URL) => Promise<void>) {}

  search(keyword: string): Promise<void> {
    const url = new URL("/product-list", okStoreHomeUrl);
    url.searchParams.set("query", keyword);
    return this.navigate(url);
  }
}
