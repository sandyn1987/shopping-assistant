import { buildGreenBeansSearchUrl } from "../../../src/adapters/greenBeans";
import type { SearchMode } from "./state";

export function searchUrl(input: string): URL | null {
  const keyword = input.trim();
  return keyword ? buildGreenBeansSearchUrl(keyword) : null;
}

const namedTarget = "shopping-assistant-pwa-green-beans";

interface SearchTab {
  closed: boolean;
  name: string;
  opener: unknown;
  location: Pick<Location, "replace">;
}

function navigateDetached(tab: SearchTab, url: URL): void {
  // Disown the opener before sending a newly opened context to the external site.
  if (tab.opener !== null) tab.opener = null;
  if (tab.opener !== null) throw new Error("The browser did not detach the opener.");
  tab.location.replace(url.href);
}

interface SearchBrowser {
  location: Pick<Location, "assign">;
  open(url: string, target: string): SearchTab | null;
}

export function createSearchLauncher(browser: SearchBrowser) {
  let namedTab: SearchTab | null = null;

  return (url: URL, mode: SearchMode): { accepted: boolean; result: string } => {
    try {
      if (mode === "same") {
        browser.location.assign(url.href);
        return { accepted: true, result: "同一画面の遷移を呼び出しました" };
      }

      const existing = mode === "named" && namedTab && !namedTab.closed ? namedTab : null;
      if (existing) {
        try {
          navigateDetached(existing, url);
          return { accepted: true, result: "保持していたタブへの遷移を呼び出しました" };
        } catch {
          // Cross-origin policies can prevent the opener-less tab from navigating again.
          namedTab = null;
        }
      }

      const tab = browser.open("", mode === "named" && !existing ? namedTarget : "_blank");
      if (!tab) return { accepted: false, result: "タブを開けませんでした（ポップアップ制限など）" };
      if (existing) tab.name = namedTarget;
      navigateDetached(tab, url);
      if (mode === "named") namedTab = tab;
      if (existing) return { accepted: true, result: "再利用できなかったため新規タブの遷移を呼び出しました" };
      return { accepted: true, result: mode === "named" ? "固定名でタブの起動を呼び出しました" : "新規タブの遷移を呼び出しました" };
    } catch {
      if (mode === "named") namedTab = null;
      return { accepted: false, result: "ブラウザが遷移を受け付けませんでした" };
    }
  };
}
