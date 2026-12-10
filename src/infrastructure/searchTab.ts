export class SearchTab {
  private tabId: number | undefined;

  async navigate(url: URL): Promise<void> {
    const { id: windowId } = await chrome.windows.getCurrent();
    const tabId = await this.findReusableTab(url.origin, windowId);
    if (tabId !== undefined) {
      try {
        await chrome.tabs.update(tabId, { url: url.href, active: true });
        return;
      } catch (error) {
        // A tab can close after get() succeeds. An eligible tab with a failed update should be retried by the user.
        if (await this.findReusableTab(url.origin, windowId) !== undefined) throw error;
      }
    }

    const tab = await chrome.tabs.create({ url: url.href, windowId, active: true });
    this.tabId = tab.id;
  }

  private async findReusableTab(origin: string, windowId: number | undefined): Promise<number | undefined> {
    const tabId = this.tabId;
    if (tabId === undefined) return undefined;

    // Chrome rejects get() when the user has closed the search tab.
    const tab = await chrome.tabs.get(tabId).catch(() => undefined);
    if (!tab || tab.windowId !== windowId) return undefined;

    const tabUrl = tab.pendingUrl ?? tab.url;
    return tabUrl && new URL(tabUrl).origin === origin ? tabId : undefined;
  }
}
