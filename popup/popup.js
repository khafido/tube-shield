TSlog.setContext("popup")

const el = {
  counter: document.getElementById("counter"),
  masterToggle: document.getElementById("masterToggle"),
  keywordInput: document.getElementById("keywordInput"),
  addBtn: document.getElementById("addBtn"),
  restoreBtn: document.getElementById("restoreBtn"),
  refreshBtn: document.getElementById("refreshBtn"),
  themeBtn: document.getElementById("themeBtn"),
  versionLabel: document.getElementById("versionLabel"),
  listContainer: document.getElementById("listContainer")
}

let blocklist = []
let enabled = true
let theme = "light"
let counter = 0

function applyTheme(value) {
  theme = value === "dark" ? "dark" : "light"
  document.documentElement.setAttribute("data-theme", theme)
}

async function init() {
  const data = await chrome.storage.local.get(TS_DEFAULTS)
  blocklist = data.blocklist
  enabled = data.enabled
  counter = data.counter
  theme = data.theme

  applyTheme(theme)
  el.masterToggle.checked = enabled
  updateCounter()
  renderList()

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
    if (tab) {
      const count = await chrome.tabs.sendMessage(tab.id, { action: "getHiddenCount" })
      if (typeof count === "number") {
        counter = count
        updateCounter()
      }
    }
  } catch (e) {
    // Not on YouTube or content script not ready — use stored counter
  }

  TSlog.log("init: enabled=" + enabled + " theme=" + theme + " blocklist=" + blocklist.length + " debug=" + TSlog.isDebug())
}

function updateCounter() {
  el.counter.textContent = counter === 0 ? "0 blocked" : `${counter} blocked`
}

function renderList() {
  el.listContainer.innerHTML = ""

  if (blocklist.length === 0) {
    const empty = document.createElement("div")
    empty.className = "empty-state"
    empty.textContent = "No blocked keywords yet."
    el.listContainer.appendChild(empty)
    return
  }

  const sorted = [...blocklist].sort((a, b) =>
    a.localeCompare(b, undefined, { sensitivity: "base" })
  )
  sorted.forEach(keyword => {
    const badge = document.createElement("span")
    badge.className = "keyword-badge"

    const text = document.createElement("span")
    text.textContent = keyword

    const delBtn = document.createElement("button")
    delBtn.className = "delete-btn"
    delBtn.innerHTML = `<svg width="10" height="10" viewBox="0 0 10 10" fill="none">
      <path d="M2 2l6 6M8 2l-6 6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>
    </svg>`
    delBtn.setAttribute("aria-label", `Remove ${keyword}`)

    delBtn.addEventListener("click", () => removeKeyword(keyword, badge))

    badge.appendChild(text)
    badge.appendChild(delBtn)
    el.listContainer.appendChild(badge)
  })
}

async function removeKeyword(keyword, badge) {
  TSlog.log("removeKeyword: '" + keyword + "'")
  badge.classList.add("removing")
  await new Promise(r => setTimeout(r, 200))

  const { blocklist: fresh } = await chrome.storage.local.get({ blocklist: TS_DEFAULTS.blocklist })
  const updated = fresh.filter(k => k !== keyword)
  await chrome.storage.local.set({ blocklist: updated })
  blocklist = updated
  renderList()
  TSlog.log("removeKeyword: done (blocklist size=" + updated.length + ")")
}

async function addKeyword() {
  const raw = el.keywordInput.value.trim()
  if (!raw) {
    TSlog.debug("addKeyword: rejected (empty)")
    return
  }

  const keywords = raw.split(",").map(k => k.trim()).filter(k => k.length > 0)
  const added = []

  for (let i = 0; i < keywords.length; i++) {
    const keyword = keywords[i]
    if (keyword.length > TS_MAX_KEYWORD_LENGTH) {
      TSlog.debug("addKeyword: rejected (too long) '" + keyword + "'")
      continue
    }
    const normalized = normalizeText(keyword)
    if (blocklist.some(k => normalizeText(k) === normalized)) {
      TSlog.log("addKeyword: rejected (duplicate) '" + keyword + "'")
      continue
    }
    blocklist.push(keyword)
    added.push(keyword)
  }

  if (added.length > 0) {
    await chrome.storage.local.set({ blocklist })
    el.keywordInput.value = ""
    renderList()
    TSlog.log("addKeyword: added " + added.length + " keyword(s) (blocklist size=" + blocklist.length + ")")
  }
}

async function restoreDefaults() {
  const { blocklist: fresh } = await chrome.storage.local.get({ blocklist: TS_DEFAULTS.blocklist })
  const merged = [...new Set([...TS_DEFAULTS.blocklist, ...fresh])]
  await chrome.storage.local.set({ blocklist: merged, counter: 0 })
  blocklist = merged
  counter = 0
  updateCounter()
  renderList()
  TSlog.log("restoreDefaults: merged " + fresh.length + " → " + merged.length + " keywords, reset counters")
}

async function refreshComments() {
  const originalText = el.refreshBtn.textContent
  el.refreshBtn.disabled = true
  el.refreshBtn.textContent = "Refreshing..."
  TSlog.log("refreshComments: sending rescanComments to active tab")

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
    if (!tab) throw new Error("no active tab")
    await chrome.tabs.sendMessage(tab.id, { action: "rescanComments" })
    el.refreshBtn.textContent = "Done!"
    TSlog.log("refreshComments: success on tab " + tab.id)
  } catch (e) {
    el.refreshBtn.textContent = "Not on YouTube"
    TSlog.warn("refreshComments: failed", e && e.message)
  }

  setTimeout(() => {
    el.refreshBtn.disabled = false
    el.refreshBtn.textContent = originalText
  }, 1500)
}

let debugClickCount = 0
let debugClickTimer = null

async function toggleDebug() {
  const next = !TSlog.isDebug()
  await chrome.storage.local.set({ debug: next })
  const label = next ? "Debug ON" : "Debug OFF"
  el.versionLabel.textContent = label
  TSlog.log("debug " + (next ? "enabled" : "disabled"))
  clearTimeout(debugClickTimer)
  debugClickTimer = setTimeout(() => {
    el.versionLabel.textContent = "v1.0.0"
  }, 2000)
}

el.versionLabel.addEventListener("click", () => {
  debugClickCount++
  if (debugClickTimer) clearTimeout(debugClickTimer)
  debugClickTimer = setTimeout(() => {
    debugClickCount = 0
  }, 2000)
  if (debugClickCount >= 5) {
    debugClickCount = 0
    toggleDebug()
  }
})

el.addBtn.addEventListener("click", addKeyword)
el.restoreBtn.addEventListener("click", restoreDefaults)
el.refreshBtn.addEventListener("click", refreshComments)
el.themeBtn.addEventListener("click", async () => {
  const next = theme === "dark" ? "light" : "dark"
  applyTheme(next)
  await chrome.storage.local.set({ theme: next })
  TSlog.log("theme toggled → " + next)
})
el.keywordInput.addEventListener("keydown", e => {
  if (e.key === "Enter") addKeyword()
})

el.masterToggle.addEventListener("change", async () => {
  enabled = el.masterToggle.checked
  await chrome.storage.local.set({ enabled })
  TSlog.log("masterToggle → " + enabled)
})

chrome.storage.onChanged.addListener((changes) => {
  if (changes.counter) {
    counter = changes.counter.newValue
    updateCounter()
  }
  if (changes.blocklist) {
    blocklist = changes.blocklist.newValue
    renderList()
    TSlog.debug("storage.onChanged: blocklist → " + blocklist.length + " items")
  }
  if (changes.theme) {
    applyTheme(changes.theme.newValue)
  }
  if (changes.debug) {
    TSlog.log("storage.onChanged: debug → " + changes.debug.newValue)
  }
})

init()
