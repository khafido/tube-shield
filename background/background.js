importScripts("../shared/defaults.js", "../shared/normalizer.js", "../shared/logger.js")

TSlog.setContext("bg")

chrome.runtime.onInstalled.addListener(async () => {
  const existing = await chrome.storage.local.get()
  if (!existing.blocklist) {
    await chrome.storage.local.set(TS_DEFAULTS)
    TSlog.log("onInstalled: defaults written to storage")
  } else {
    TSlog.log("onInstalled: existing blocklist found, skipping defaults")
  }
})

chrome.runtime.onMessage.addListener((message) => {
  TSlog.debug("onMessage: unknown action '" + message.action + "'")
})

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId === "add-keyword" && info.selectionText) {
    const value = info.selectionText.trim()
    if (!value || value.length > TS_MAX_KEYWORD_LENGTH) {
      TSlog.warn("contextMenu: rejected selection (empty or too long)", value)
      return
    }

    const { blocklist } = await chrome.storage.local.get({ blocklist: TS_DEFAULTS.blocklist })

    const normalized = normalizeText(value)
    const exists = blocklist.some(k => normalizeText(k) === normalized)
    if (exists) {
      TSlog.log("contextMenu: keyword already exists '" + value + "'")
      chrome.tabs.sendMessage(tab.id, { action: "keywordExists", keyword: value }).catch(() => {})
      return
    }

    blocklist.push(value)
    await chrome.storage.local.set({ blocklist })
    TSlog.log("contextMenu: added keyword '" + value + "' (blocklist size=" + blocklist.length + ")")
    chrome.tabs.sendMessage(tab.id, { action: "keywordAdded", keyword: value }).catch(() => {})
  }
})

chrome.contextMenus.removeAll(() => {
  chrome.contextMenus.create({
    id: "add-keyword",
    title: 'Block "%s" on YouTube',
    contexts: ["selection"],
    documentUrlPatterns: ["https://www.youtube.com/*"]
  })
})
