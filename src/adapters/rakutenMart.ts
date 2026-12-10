import type { StoreAdapter } from "./storeAdapter";

export class RakutenMartAdapter implements StoreAdapter {
  readonly id = "rakuten";
  readonly name = "楽天マート";

  constructor(private readonly navigate: (url: URL) => Promise<void>) {}

  search(keyword: string): Promise<void> {
    const url = new URL("https://sm.rakuten.co.jp/search");
    url.searchParams.set("keyword", keyword);
    return this.navigate(url);
  }
}
