import type { StoreId } from "../core/types";
import { element } from "./dom";

export interface StoreOption {
  id: StoreId;
  name: string;
  available: boolean;
}

export function storeSelect(stores: readonly StoreOption[], current: StoreId, selectStore: (id: StoreId) => void): HTMLSelectElement {
  const select = element("select");
  select.id = "store-select";
  const options = stores.some((store) => store.id === current)
    ? stores : [{ id: current, name: "保存済みのサービス", available: false }, ...stores];
  for (const store of options) {
    const option = element("option", "", store.available ? store.name : `${store.name}（未対応）`);
    option.value = store.id;
    option.disabled = !store.available;
    select.append(option);
  }
  select.value = current;
  select.addEventListener("change", () => {
    if (select.selectedOptions[0]?.disabled || !select.value) {
      select.value = current;
      return;
    }
    selectStore(select.value);
  });
  return select;
}
