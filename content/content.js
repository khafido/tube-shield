const HIDDEN_CLASS = "ts-hidden"

TSlog.setContext("content")

const style = document.createElement("style")
style.textContent = `.${HIDDEN_CLASS} { display: none !important; }`
document.head.appendChild(style)

let enabled = true
let blocklist = []
let triggers = []
let ready = false

const rawCache = new WeakMap()
const textCache = new WeakMap()

function getCachedText(comment) {
  const raw = comment.textContent || ""
  if (rawCache.get(comment) === raw) {
    return textCache.get(comment) || ""
  }
  const text = normalizeText(raw)
  rawCache.set(comment, raw)
  textCache.set(comment, text)
  return text
}

function updateTriggers() {
  triggers = blocklist.map(k => normalizeText(k))
}

async function loadSettings() {
  const data = await chrome.storage.local.get(TS_DEFAULTS)
  enabled = data.enabled
  blocklist = data.blocklist
  updateTriggers()
  TSlog.log("loadSettings: enabled=" + enabled + " blocklist=" + blocklist.length + " triggers=" + triggers.length)
  return data
}

function getCommentsRoot() {
  return document.querySelector("ytd-comments") || document.querySelector("#comments") || document.body
}

let toastTimer = null

function showToast(message, color) {
  let toast = document.getElementById("ts-toast")
  if (!toast) {
    toast = document.createElement("div")
    toast.id = "ts-toast"
    toast.style.cssText = `
      position: fixed;
      bottom: 20px;
      right: 20px;
      z-index: 2147483647;
      padding: 10px 16px;
      border-radius: 8px;
      background: rgba(15, 15, 15, 0.95);
      backdrop-filter: blur(12px);
      border: 1px solid #303030;
      color: #F1F1F1;
      font-family: "Roboto", system-ui, -apple-system, "Segoe UI", sans-serif;
      font-size: 13px;
      font-weight: 500;
      box-shadow: 0 4px 20px rgba(0, 0, 0, 0.5);
      transition: opacity 300ms ease, transform 300ms ease;
      opacity: 0;
      transform: translateY(10px);
      pointer-events: none;
      max-width: 300px;
    `
    document.body.appendChild(toast)
  }

  toast.textContent = message
  toast.style.borderColor = color || "#FF0000"
  toast.style.opacity = "1"
  toast.style.transform = "translateY(0)"

  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    toast.style.opacity = "0"
    toast.style.transform = "translateY(10px)"
  }, 2500)
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.action === "getHiddenCount") {
    sendResponse(document.querySelectorAll(`.${HIDDEN_CLASS}`).length)
  } else if (message.action === "keywordAdded") {
    TSlog.debug("onMessage: keywordAdded '" + message.keyword + "'")
    showToast(`Blocked keyword added: "${message.keyword}"`, "#FF0000")
  } else if (message.action === "keywordExists") {
    TSlog.debug("onMessage: keywordExists '" + message.keyword + "'")
    showToast(`Already in blocklist: "${message.keyword}"`, "#3EA6FF")
  } else if (message.action === "rescanComments") {
    TSlog.log("onMessage: rescanComments requested")
    forceRescan()
  } else {
    TSlog.debug("onMessage: unknown action '" + message.action + "'")
  }
})

function scanAndHide(root) {
  if (!enabled || triggers.length === 0) {
    TSlog.debug("scanAndHide: skipped (enabled=" + enabled + " triggers=" + triggers.length + ")")
    if (triggers.length === 0) {
      chrome.storage.local.set({ counter: 0 }).catch(() => {})
    }
    return
  }

  const comments = root.querySelectorAll("ytd-comment-thread-renderer, ytd-comment-renderer")
  let spamCount = 0
  let unhiddenCount = 0
  let skippedCount = 0
  const verbose = TSlog.isDebug()

  comments.forEach((comment, index) => {
    const raw = comment.textContent || ""

    if (comment.dataset.tsChecked && rawCache.get(comment) === raw) {
      skippedCount++
      return
    }

    comment.dataset.tsChecked = "true"
    const text = getCachedText(comment)
    let matchedTrigger = null
    for (let t = 0; t < triggers.length; t++) {
      if (text.indexOf(triggers[t]) !== -1) {
        matchedTrigger = triggers[t]
        break
      }
    }
    const isSpam = matchedTrigger !== null
    const wasHidden = comment.classList.contains(HIDDEN_CLASS)

    if (isSpam && !wasHidden) {
      comment.classList.add(HIDDEN_CLASS)
      spamCount++
      if (verbose) TSlog.debug("#" + index + " HIDE (matched '" + matchedTrigger + "')")
    } else if (!isSpam && wasHidden) {
      comment.classList.remove(HIDDEN_CLASS)
      unhiddenCount++
      if (verbose) TSlog.debug("#" + index + " SHOW (no match, was hidden)")
    } else if (verbose) {
      TSlog.debug("#" + index + " unchanged (isSpam=" + isSpam + " wasHidden=" + wasHidden + ")")
    }
  })

  TSlog.log("scanAndHide: total=" + comments.length + " hid=" + spamCount + " unhid=" + unhiddenCount + " skipped=" + skippedCount)

  const hiddenCount = document.querySelectorAll(`.${HIDDEN_CLASS}`).length
  chrome.storage.local.set({ counter: hiddenCount }).catch(() => {})
}

function forceRescan() {
  let clearedHidden = 0
  let clearedChecked = 0
  document.querySelectorAll(`.${HIDDEN_CLASS}`).forEach(el => {
    el.classList.remove(HIDDEN_CLASS)
    clearedHidden++
  })
  document.querySelectorAll(COMMENT_SEL).forEach(el => {
    delete el.dataset.tsChecked
    clearedChecked++
  })
  TSlog.log("forceRescan: cleared " + clearedHidden + " hidden, " + clearedChecked + " checked flags")
  scanAndHide(getCommentsRoot())
}

let scanQueued = false
let pendingTargets = []

function scheduleScan(target) {
  pendingTargets.push(target)
  if (scanQueued) return
  scanQueued = true
  requestAnimationFrame(() => {
    scanQueued = false
    const targets = pendingTargets
    pendingTargets = []
    TSlog.debug("scheduleScan: flushing " + targets.length + " target(s)")
    for (let i = 0; i < targets.length; i++) {
      scanAndHide(targets[i])
    }
  })
}

const COMMENT_SEL = "ytd-comment-thread-renderer, ytd-comment-renderer"

function observeYouTube() {
  const observer = new MutationObserver(mutations => {
    for (let m = 0; m < mutations.length; m++) {
      const mutation = mutations[m]
      if (mutation.addedNodes.length === 0) continue

      let hasComments = false
      for (let n = 0; n < mutation.addedNodes.length; n++) {
        const node = mutation.addedNodes[n]
        if (node.nodeType !== 1) continue
        if (node.matches(COMMENT_SEL) || node.querySelector(COMMENT_SEL)) {
          hasComments = true
          break
        }
      }

      if (hasComments) {
        scheduleScan(mutation.target)
      }
    }
  })

  observer.observe(document.body, { childList: true, subtree: true })
}

chrome.storage.onChanged.addListener(changes => {
  if (!ready) return
  if (changes.enabled) {
    enabled = changes.enabled.newValue
    TSlog.log("storage.onChanged: enabled " + changes.enabled.oldValue + " → " + changes.enabled.newValue)
    if (!enabled) {
      document.querySelectorAll(`.${HIDDEN_CLASS}`).forEach(el => {
        el.classList.remove(HIDDEN_CLASS)
      })
      document.querySelectorAll(COMMENT_SEL).forEach(el => {
        delete el.dataset.tsChecked
      })
      chrome.storage.local.set({ counter: 0 }).catch(() => {})
    } else {
      scanAndHide(getCommentsRoot())
    }
  }
  if (changes.blocklist) {
    blocklist = changes.blocklist.newValue
    updateTriggers()
    const oldLen = changes.blocklist.oldValue ? changes.blocklist.oldValue.length : 0
    const newLen = changes.blocklist.newValue.length
    TSlog.log("storage.onChanged: blocklist " + oldLen + " → " + newLen + " items")
    if (oldLen > newLen) {
      forceRescan()
    } else {
      const root = getCommentsRoot()
      root.querySelectorAll(COMMENT_SEL).forEach(el => {
        delete el.dataset.tsChecked
      })
      scanAndHide(root)
    }
  }
  if (changes.debug) {
    TSlog.log("storage.onChanged: debug " + changes.debug.oldValue + " → " + changes.debug.newValue)
  }
})

loadSettings().then(async () => {
  await chrome.storage.local.set({ counter: 0 })
  ready = true
  observeYouTube()
  scanAndHide(getCommentsRoot())
  TSlog.log("content script ready")
}).catch(err => {
  TSlog.error("content script init failed", err)
})
