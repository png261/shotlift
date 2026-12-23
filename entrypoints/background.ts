import { dataUrlToBytes } from '@/utils/layout';
import { putShot } from '@/utils/store';

export default defineBackground(() => {
  // No popup: one click (or Alt+Shift+S) captures the visible part of the tab and opens the editor.
  browser.action.onClicked.addListener(async (tab) => {
    let captured = false;
    try {
      const dataUrl = await browser.tabs.captureVisibleTab(tab.windowId, { format: 'png' });
      const { mime, bytes } = dataUrlToBytes(dataUrl);
      await putShot(new Blob([bytes], { type: mime }));
      captured = true;
    } catch {
      // Chrome does not allow capturing its own pages or the Web Store. The editor explains this.
    }
    const url = browser.runtime.getURL('/editor.html') + (captured ? '?capture=ok' : '?capture=failed');
    await browser.tabs.create({
      url,
      ...(typeof tab.index === 'number' ? { index: tab.index + 1 } : {}),
      ...(typeof tab.id === 'number' && tab.id >= 0 ? { openerTabId: tab.id } : {}),
    });
  });
});
