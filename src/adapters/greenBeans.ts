import type { StoreAdapter } from "./storeAdapter";

export const greenBeansHomeUrl = "https://greenbeans.com/";

export function buildGreenBeansSearchUrl(keyword: string): URL {
  const url = new URL("/products/search", greenBeansHomeUrl);
  url.searchParams.set("q", keyword);
  return url;
}

export class GreenBeansAdapter implements StoreAdapter {
  readonly id = "green";
  readonly name = "Green Beans";

  constructor(private readonly navigate: (url: URL) => Promise<void>) {}

  search(keyword: string): Promise<void> {
    return this.navigate(buildGreenBeansSearchUrl(keyword));
  }
}
