import type { StoreId } from "../core/types";
import type { StoreAdapter } from "./storeAdapter";

export class StoreRegistry {
  private readonly adapters = new Map<StoreId, StoreAdapter>();

  register(adapter: StoreAdapter): void {
    this.adapters.set(adapter.id, adapter);
  }

  get(id: StoreId): StoreAdapter | undefined {
    return this.adapters.get(id);
  }

  list(): StoreAdapter[] {
    return [...this.adapters.values()];
  }
}
