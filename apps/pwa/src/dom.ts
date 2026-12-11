export function byId<T extends HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Missing element #${id}`);
  return node as T;
}

export async function copyText(
  field: HTMLInputElement | HTMLTextAreaElement,
  text: string,
  show: (message: string) => void,
  prepareManualCopy?: () => void,
): Promise<void> {
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
    show("コピーしました。");
  } catch {
    prepareManualCopy?.();
    field.focus();
    field.select();
    show("自動でコピーできませんでした。欄から手動でコピーしてください。");
  }
}

export function registerWorker(onFailure: () => void): void {
  if (import.meta.env.PROD && "serviceWorker" in navigator) {
    const worker = new URL("sw.js", new URL(import.meta.env.BASE_URL, location.href));
    void navigator.serviceWorker.register(worker).catch(onFailure);
  }
}
