import type { StoreId } from "../core/types";

export interface StoreAdapter {
  readonly id: StoreId;
  readonly name: string;
  search(keyword: string): Promise<void>;
}
