import { greenBeansHomeUrl, GreenBeansAdapter } from "../../../src/adapters/greenBeans";
import { okStoreHomeUrl, OkStoreAdapter } from "../../../src/adapters/okStore";
import { rakutenMartHomeUrl, RakutenMartAdapter } from "../../../src/adapters/rakutenMart";
import { StoreRegistry } from "../../../src/adapters/storeRegistry";

const stores = {
  green: { Adapter: GreenBeansAdapter, homeUrl: greenBeansHomeUrl },
  rakuten: { Adapter: RakutenMartAdapter, homeUrl: rakutenMartHomeUrl },
  ok: { Adapter: OkStoreAdapter, homeUrl: okStoreHomeUrl },
};

export const defaultStoreId = "green";
export const supportedStoreIds = Object.keys(stores);

export function isSupportedStore(id: string): id is keyof typeof stores {
  return Object.hasOwn(stores, id);
}

export function storeHomeUrl(id: string): string | undefined {
  return isSupportedStore(id) ? stores[id].homeUrl : undefined;
}

export function createPwaStoreRegistry(navigate: (url: URL) => Promise<void>): StoreRegistry {
  const registry = new StoreRegistry();
  for (const { Adapter } of Object.values(stores)) registry.register(new Adapter(navigate));
  return registry;
}
