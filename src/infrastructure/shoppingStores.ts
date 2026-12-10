import { GreenBeansAdapter } from "../adapters/greenBeans";
import { OkStoreAdapter } from "../adapters/okStore";
import { RakutenMartAdapter } from "../adapters/rakutenMart";
import { StoreRegistry } from "../adapters/storeRegistry";
import { SearchTab } from "./searchTab";

export function createShoppingStoreRegistry(): StoreRegistry {
  const registry = new StoreRegistry();
  for (const Adapter of [GreenBeansAdapter, RakutenMartAdapter, OkStoreAdapter]) {
    const searchTab = new SearchTab();
    registry.register(new Adapter((url) => searchTab.navigate(url)));
  }
  return registry;
}
