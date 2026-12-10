import type { StoreRegistry } from "../adapters/storeRegistry";
import type { StoreId } from "./types";

type SearchError = "empty-keyword" | "unsupported-store" | "adapter-failed";

export type SearchState = { lastKeyword: string | null } & (
  | { status: "idle" | "searching" | "success" }
  | { status: "error"; error: SearchError }
);

export class SearchController {
  private current: SearchState = { status: "idle", lastKeyword: null };

  constructor(private readonly registry: StoreRegistry) {}

  get state(): SearchState {
    return this.current;
  }

  async search(storeId: StoreId, input: string): Promise<void> {
    if (this.current.status === "searching") return;

    const keyword = input.trim();
    const adapter = this.registry.get(storeId);
    const { lastKeyword } = this.current;
    if (!keyword || !adapter) {
      this.current = {
        status: "error",
        lastKeyword,
        error: keyword ? "unsupported-store" : "empty-keyword",
      };
      return;
    }

    this.current = { status: "searching", lastKeyword: keyword };
    try {
      await adapter.search(keyword);
      this.current = { status: "success", lastKeyword: keyword };
    } catch {
      this.current = { status: "error", lastKeyword: keyword, error: "adapter-failed" };
    }
  }
}
