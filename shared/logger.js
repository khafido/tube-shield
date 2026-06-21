(function () {
  var CONTEXT_COLORS = {
    bg: "#FF0000",
    content: "#3EA6FF",
    popup: "#00C853"
  }

  var context = "bg"
  var color = CONTEXT_COLORS.bg
  var debug = false

  function tag() {
    return "%c[TubeShield:" + context + "]"
  }

  function style() {
    return "color:" + color + ";font-weight:600"
  }

  function log() {
    var args = Array.prototype.slice.call(arguments)
    console.log.apply(console, [tag(), style()].concat(args))
  }

  function warn() {
    var args = Array.prototype.slice.call(arguments)
    console.warn.apply(console, [tag(), style()].concat(args))
  }

  function error() {
    var args = Array.prototype.slice.call(arguments)
    console.error.apply(console, [tag(), style()].concat(args))
  }

  function debugLog() {
    if (!debug) return
    var args = Array.prototype.slice.call(arguments)
    console.log.apply(console, [tag(), style()].concat(args))
  }

  function setContext(name) {
    context = name
    color = CONTEXT_COLORS[name] || "#FF0000"
  }

  function isDebug() {
    return debug
  }

  function setDebug(value) {
    debug = !!value
  }

  if (self.chrome && self.chrome.storage && self.chrome.storage.local) {
    self.chrome.storage.local.get({ debug: false }).then(function (data) {
      debug = !!data.debug
    }).catch(function () {})

    self.chrome.storage.onChanged.addListener(function (changes) {
      if (changes.debug) {
        debug = !!changes.debug.newValue
      }
    })
  }

  self.TSlog = {
    setContext: setContext,
    setDebug: setDebug,
    isDebug: isDebug,
    log: log,
    warn: warn,
    error: error,
    debug: debugLog
  }
})()
