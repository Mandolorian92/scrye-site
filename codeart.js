/* ============================================================
   Code-art render layer — turns the WebGL scene into colorized
   monospace characters instead of photoreal/wireframe pixels,
   echoing a "the picture is made of code" aesthetic. Canvas-based
   (not DOM-table), so it stays fast enough for a scroll-driven,
   continuously-animated scene.
   ============================================================ */

var CODE_CHARS = " .`'\",:;-_~+=<>/\\|()[]{}*^%$#@!?iIlL1oO0xXzZabcdefghjkmnpqrstuvwy".split("");
// Order matters: roughly sparse/thin -> dense/bold, used to pick a
// glyph by local brightness. Weighted toward "code-looking" symbols
// rather than a classic block-shading ramp.

export function createCodeArt(opts) {
  opts = opts || {};
  var cellSize = opts.cellSize || 11; // px per character cell at CSS scale
  var charset = opts.charset || CODE_CHARS;
  var saturationBoost = opts.saturationBoost != null ? opts.saturationBoost : 1.5;
  var brightnessFloor = opts.brightnessFloor != null ? opts.brightnessFloor : 0.12;

  var outCanvas = document.createElement("canvas");
  var ctx = outCanvas.getContext("2d");
  var sampleCanvas = document.createElement("canvas");
  var sctx = sampleCanvas.getContext("2d", { willReadFrequently: true });
  var bgCanvas = document.createElement("canvas");
  var bgCtx = bgCanvas.getContext("2d");

  var cols = 0, rows = 0;
  var cssW = 0, cssH = 0;
  var dpr = Math.min(window.devicePixelRatio || 1, 2);

  // Simple deterministic PRNG so the scattered background doesn't
  // reshuffle on every resize/redraw.
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  var BRACKET_CLUSTERS = ["{ }", "[ ]", "( )", "< >", "/* */", "=> ", "::", "?.", "&&", "||", "0x", "+=", "!=="];

  function paintBackground(widthCss, heightCss) {
    bgCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    bgCtx.clearRect(0, 0, widthCss, heightCss);
    bgCtx.fillStyle = "#000";
    bgCtx.fillRect(0, 0, widthCss, heightCss);

    var rnd = mulberry32(20260101);
    // Scattered "+" sparkle marks, like faint distant stars.
    bgCtx.font = "11px monospace";
    var sparkleCount = Math.round((widthCss * heightCss) / 9000);
    for (var i = 0; i < sparkleCount; i++) {
      var sx = rnd() * widthCss, sy = rnd() * heightCss;
      var op = 0.15 + rnd() * 0.35;
      bgCtx.fillStyle = "rgba(255,255,255," + op.toFixed(2) + ")";
      bgCtx.fillText("+", sx, sy);
    }
    // A handful of faint, small floating code-fragment clusters.
    var clusterCount = Math.round((widthCss * heightCss) / 70000);
    for (var c = 0; c < clusterCount; c++) {
      var cx = rnd() * widthCss, cy = rnd() * heightCss;
      var lines = 1 + Math.floor(rnd() * 3);
      bgCtx.font = (9 + Math.floor(rnd() * 3)) + "px monospace";
      for (var li = 0; li < lines; li++) {
        var frag = BRACKET_CLUSTERS[Math.floor(rnd() * BRACKET_CLUSTERS.length)];
        var hue = 25 + rnd() * 180;
        bgCtx.fillStyle = "hsla(" + Math.round(hue) + ",45%,55%," + (0.12 + rnd() * 0.18).toFixed(2) + ")";
        bgCtx.fillText(frag, cx + rnd() * 8, cy + li * 12);
      }
    }
  }

  function resize(widthCss, heightCss) {
    cssW = widthCss; cssH = heightCss;
    cols = Math.max(1, Math.round(widthCss / cellSize));
    rows = Math.max(1, Math.round(heightCss / cellSize));
    sampleCanvas.width = cols;
    sampleCanvas.height = rows;
    outCanvas.width = Math.round(widthCss * dpr);
    outCanvas.height = Math.round(heightCss * dpr);
    outCanvas.style.width = widthCss + "px";
    outCanvas.style.height = heightCss + "px";
    bgCanvas.width = Math.round(widthCss * dpr);
    bgCanvas.height = Math.round(heightCss * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.font = (cellSize * 1.05) + "px 'Courier New', monospace";
    ctx.textBaseline = "top";
    paintBackground(widthCss, heightCss);
  }

  function rgbToHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    var max = Math.max(r, g, b), min = Math.min(r, g, b);
    var h, s, l = (max + min) / 2;
    if (max === min) { h = s = 0; }
    else {
      var d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      switch (max) {
        case r: h = (g - b) / d + (g < b ? 6 : 0); break;
        case g: h = (b - r) / d + 2; break;
        default: h = (r - g) / d + 4;
      }
      h /= 6;
    }
    return [h, s, l];
  }

  // Sprite-atlas: each (glyph, color-bucket) combination is rasterized
  // ONCE to its own tiny canvas and cached; every frame just blits
  // (drawImage) those tiles instead of calling fillText per cell.
  // fillText at ~8-10k calls/frame was the actual bottleneck (~8fps);
  // repeated drawImage of cached bitmaps is dramatically cheaper.
  var HUE_STEPS = 18, LIGHT_STEPS = 6;
  var tileCache = Object.create(null);
  var tilePx = Math.ceil(cellSize * dpr);

  function getTile(charCode, hi, li) {
    var key = charCode * 1000 + hi * LIGHT_STEPS + li;
    var tile = tileCache[key];
    if (tile) return tile;

    var hue = Math.round((hi / HUE_STEPS) * 360);
    var light = Math.round(15 + (li / (LIGHT_STEPS - 1)) * 65);

    tile = document.createElement("canvas");
    tile.width = tilePx;
    tile.height = tilePx;
    var tctx = tile.getContext("2d");
    tctx.scale(dpr, dpr);
    tctx.font = (cellSize * 1.05) + "px 'Courier New', monospace";
    tctx.textBaseline = "top";
    tctx.fillStyle = "hsl(" + hue + ",70%," + light + "%)";
    tctx.fillText(String.fromCharCode(charCode), 0, 0);

    tileCache[key] = tile;
    return tile;
  }

  function draw(sourceCanvas) {
    // `sourceCanvas` must already BE cols x rows (render the WebGL
    // scene directly at this low resolution -- see getGridSize()).
    // Downsampling a full-screen-res canvas via drawImage here instead
    // was the actual bottleneck (~87ms/frame): a 1:1 copy is cheap,
    // a large resample is not.
    if (!cols || !rows) return;
    sctx.drawImage(sourceCanvas, 0, 0, cols, rows);
    var data;
    try {
      data = sctx.getImageData(0, 0, cols, rows).data;
    } catch (e) {
      return; // tainted canvas or not ready yet
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(bgCanvas, 0, 0);

    for (var y = 0; y < rows; y++) {
      for (var x = 0; x < cols; x++) {
        var i = (y * cols + x) * 4;
        var rr = data[i], gg = data[i + 1], bb = data[i + 2];
        var lum = (0.299 * rr + 0.587 * gg + 0.114 * bb) / 255;
        if (lum < brightnessFloor * 0.15) continue;

        var charIdx = Math.min(charset.length - 1, Math.floor(lum * charset.length));
        var ch = charset[charIdx];
        if (ch === " ") continue;

        var hsl = rgbToHsl(rr, gg, bb);
        var l = Math.max(lum, brightnessFloor);
        var hi = Math.min(HUE_STEPS - 1, Math.floor(hsl[0] * HUE_STEPS));
        var li = Math.min(LIGHT_STEPS - 1, Math.floor(Math.min(0.82, l) * LIGHT_STEPS));

        var tile = getTile(ch.charCodeAt(0), hi, li);
        ctx.drawImage(tile, Math.round(x * cellSize * dpr), Math.round(y * cellSize * dpr), tilePx, tilePx);
      }
    }
  }

  return {
    canvas: outCanvas,
    resize: resize,
    draw: draw,
    // The host must render its WebGL scene at exactly this resolution
    // (renderer.setSize(cols, rows)) rather than at full window size --
    // see the note in draw() for why.
    getGridSize: function () { return { cols: cols, rows: rows }; }
  };
}
