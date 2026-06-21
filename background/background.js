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

let pendingCount = 0
let writing = false

async function flushCounter() {
  if (writing || pendingCount === 0) return
  writing = true
  const add = pendingCount
  pendingCount = 0
  const { counter } = await chrome.storage.local.get({ counter: TS_DEFAULTS.counter })
  counter.session += add
  counter.total += add
  await chrome.storage.local.set({ counter })
  writing = false
  TSlog.log("flushCounter: wrote +" + add + " → session=" + counter.session + " total=" + counter.total)
  if (pendingCount > 0) flushCounter()
}

chrome.runtime.onMessage.addListener((message) => {
  if (message.action === "incrementCounter") {
    const count = message.count
    if (typeof count === "number" && count > 0 && Number.isFinite(count)) {
      TSlog.debug("onMessage: incrementCounter count=" + count)
      pendingCount += count
      flushCounter()
    } else {
      TSlog.warn("onMessage: invalid incrementCounter payload", message)
    }
  } else {
    TSlog.debug("onMessage: unknown action '" + message.action + "'")
  }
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
