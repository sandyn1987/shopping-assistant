import { button, element } from "./dom";

interface NoticeAction {
  label: string;
  run(): void | Promise<void>;
}

export function createStorageView(
  app: HTMLElement,
  clearMemories: () => void,
  resetData: () => void,
) {
  const notice = element("div", "app-content storage-notice");
  const card = element("section", "card");
  const message = element("p");
  message.setAttribute("role", "status");
  const retry = element("div", "storage-retry");
  card.append(message, retry);
  notice.append(card);
  notice.hidden = true;
  app.before(notice);

  const footer = element("div", "app-content storage-footer");
  const settings = element("details", "card");
  const clear = button("キーワードの記憶を消去", clearMemories);
  const reset = button("保存データをすべて初期化", resetData, "danger-quiet");
  const actions = element("div", "storage-actions");
  actions.append(clear, reset);
  settings.append(element("summary", "", "保存データの管理"), actions);
  footer.append(settings);
  footer.hidden = true;
  app.after(footer);

  return {
    announce(text: string, action?: NoticeAction): void {
      notice.hidden = !text;
      notice.classList.toggle("storage-notice-actionable", Boolean(action));
      message.textContent = text;
      retry.replaceChildren();
      if (action) {
        const control = button(action.label, async () => {
          control.disabled = true;
          try {
            await action.run();
          } finally {
            control.disabled = false;
          }
        });
        retry.append(control);
      }
    },
    updateSettings(visible: boolean, hasMemories: boolean, busy = false): void {
      footer.hidden = !visible;
      clear.disabled = !hasMemories || busy;
      reset.disabled = busy;
    },
  };
}
