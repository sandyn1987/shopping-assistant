import type { StoreAdapter } from "./storeAdapter";

const MOCK_SEARCH_DURATION_MS = 180;

export class MockStoreAdapter implements StoreAdapter {
  readonly id = "green";
  readonly name = "Green Beans";

  search(_keyword: string): Promise<void> {
    // The delay lets the panel display the same pending state as an asynchronous store search.
    return new Promise((resolve) => setTimeout(resolve, MOCK_SEARCH_DURATION_MS));
  }
}
