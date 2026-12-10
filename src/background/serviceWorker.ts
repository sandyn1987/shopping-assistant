import { enableSidePanelAction } from "../infrastructure/browser";
import { registerStorageWriter } from "../infrastructure/storage";

registerStorageWriter();

void enableSidePanelAction().catch((error: unknown) => {
  console.error("サイドパネルの起動設定に失敗しました。", error);
});
