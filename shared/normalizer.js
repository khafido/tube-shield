(function () {
  var OVERRIDES = createOverrides()
  var RANGES = [
    [0x1d400, 0x1d41a], // Bold: uppercase start, lowercase start
    [0x1d434, 0x1d44e], // Italic
    [0x1d468, 0x1d482], // Bold Italic
    [0x1d4d0, 0x1d4ea], // Bold Script
    [0x1d51e, -1     ], // Fraktur lowercase only (uppercase handled by overrides)
    [0x1d56c, 0x1d586], // Bold Fraktur
    [0x1d5a0, 0x1d5ba], // Sans-serif
    [0x1d5d4, 0x1d5ee], // Sans-serif Bold
    [0x1d608, 0x1d622], // Sans-serif Italic
    [0x1d63c, 0x1d656], // Sans-serif Bold Italic
    [0x1d670, 0x1d68a], // Monospace
  ]

  var DIGIT_STARTS = [
    0x1d7ce, // Bold 0-9
    0x1d7d8, // Double-struck 0-9
    0x1d7e2, // Sans-serif 0-9
    0x1d7ec, // Sans-serif Bold 0-9
    0x1d7f6, // Monospace 0-9
  ]

  function createOverrides() {
    var m = {}

    // Script uppercase gaps: only defined codepoints map
    var sc = {
      0x1d49c: 0, 0x1d49e: 2, 0x1d49f: 3, 0x1d4a2: 4, 0x1d4a5: 6,
      0x1d4a9: 9, 0x1d4aa: 10, 0x1d4ab: 11, 0x1d4ac: 12, 0x1d4ae: 13,
      0x1d4af: 14, 0x1d4b0: 15, 0x1d4b1: 16, 0x1d4b2: 17, 0x1d4b3: 18,
      0x1d4b4: 19, 0x1d4b5: 20,
    }
    for (var cp in sc) { m[cp] = String.fromCharCode(97 + sc[cp]) }

    // Script lowercase gaps
    var sl = {
      0x1d4b6: 0, 0x1d4b7: 1, 0x1d4b8: 2, 0x1d4b9: 3, 0x1d4ba: 4,
      0x1d4bb: 5, 0x1d4bc: 6, 0x1d4bd: 7, 0x1d4be: 8, 0x1d4bf: 9,
      0x1d4c0: 10, 0x1d4c1: 11, 0x1d4c2: 12, 0x1d4c3: 13, 0x1d4c4: 14,
      0x1d4c5: 15, 0x1d4c6: 16, 0x1d4c7: 17, 0x1d4c8: 18, 0x1d4c9: 19,
      0x1d4ca: 20, 0x1d4cb: 21, 0x1d4cc: 22, 0x1d4cd: 23, 0x1d4ce: 24,
      0x1d4cf: 25,
    }
    for (var cp2 in sl) { m[cp2] = String.fromCharCode(97 + sl[cp2]) }

    // Fraktur uppercase gaps
    var fc = {
      0x1d504: 0, 0x1d505: 1, 0x1d507: 3, 0x1d508: 4, 0x1d509: 5,
      0x1d50a: 6, 0x1d50d: 9, 0x1d50e: 10, 0x1d50f: 11, 0x1d510: 12,
      0x1d511: 13, 0x1d512: 14, 0x1d513: 15, 0x1d514: 16, 0x1d516: 18,
      0x1d517: 19, 0x1d518: 20, 0x1d519: 21, 0x1d51a: 22, 0x1d51b: 23,
      0x1d51c: 24, 0x1d51d: 25,
    }
    for (var cp3 in fc) { m[cp3] = String.fromCharCode(97 + fc[cp3]) }

    return m
  }

  function mapCodePoint(cp) {
    if (cp >= 0x1d400 && cp <= 0x1d7ff) {
      var override = OVERRIDES[cp]
      if (override !== undefined) return override

      for (var r = 0; r < RANGES.length; r++) {
        var range = RANGES[r]
        var upperStart = range[0]
        var lowerStart = range[1]

        if (cp >= upperStart && cp < upperStart + 26) {
          return String.fromCharCode(97 + (cp - upperStart))
        }
        if (lowerStart >= 0 && cp >= lowerStart && cp < lowerStart + 26) {
          return String.fromCharCode(97 + (cp - lowerStart))
        }
      }

      for (var d = 0; d < DIGIT_STARTS.length; d++) {
        var ds = DIGIT_STARTS[d]
        if (cp >= ds && cp < ds + 10) {
          return String.fromCharCode(48 + (cp - ds))
        }
      }
    }

    return String.fromCodePoint(cp)
  }

  self.normalizeText = function (str) {
    if (!str) return ""
    var s = str.normalize("NFKC").toLowerCase()
    var parts = []
    for (var i = 0; i < s.length; i++) {
      var cp = s.codePointAt(i)
      if (cp > 0xffff) i++
      parts.push(mapCodePoint(cp))
    }
    return parts.join("")
  }
})()
