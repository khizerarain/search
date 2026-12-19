importScripts("parser.js", "mhtml.js");

const parser = globalThis.SearchParser;
const mhtml = globalThis.SearchMhtml;

function searchUrl(query) {
  return `https://chromewebstore.google.com/search/${encodeURIComponent(query)}?hl=en`;
}

function waitForTab(tabId, timeoutMs) {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    const timer = setInterval(async () => {
      try {
        const tab = await chrome.tabs.get(tabId);
        if (tab.status === "complete") {
          clearInterval(timer);
          resolve(tab);
          return;
        }
      } catch (err) {
        clearInterval(timer);
        reject(err);
        return;
      }
      if (Date.now() - started > timeoutMs) {
        clearInterval(timer);
        reject(new Error("Timed out reading the Web Store search."));
      }
    }, 150);
  });
}

async function captureSearch(tabId, query) {
  const url = searchUrl(query);
  try {
    await chrome.tabs.update(tabId, { url: "view-source:" + url });
    await waitForTab(tabId, 15000);
    const blob = await chrome.pageCapture.saveAsMHTML({ tabId });
    const html = mhtml.htmlFromMhtml(await blob.text());
    const page = parser.parseSearchHtml(html);
    if (!page.items.length) {
      throw new Error("Could not read listings from this search.");
    }
    return page;
  } finally {
    try {
      await chrome.tabs.update(tabId, { url });
    } catch (_err) {
      // The tab may have been closed while the source was open.
    }
  }
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  (async () => {
    if (message.type === "search") {
      if (!message.tabId || !message.query) {
        sendResponse({ ok: false, error: "Open a Web Store search, then click Search." });
        return;
      }
      const page = await captureSearch(message.tabId, message.query);
      sendResponse({ ok: true, page });
      return;
    }
    sendResponse({ ok: false, error: "Unknown request" });
  })().catch((err) => {
    sendResponse({ ok: false, error: err && err.message ? err.message : String(err) });
  });
  return true;
});
