/*
 * lcd.js - a tiny monochrome dot-matrix display.
 *
 * - 96 x 64 framebuffer of on/off dots
 * - 3x5 bitmap font, proportional (A-Z, Turkish letters, digits, a little punctuation)
 * - renderer: dark dots on a green backlight, faint grid of "off" cells,
 *   a soft pixel shadow and slow-fading dots (LCD ghosting)
 */
(function (global) {
  'use strict';

  var W = 96, H = 64;
  var fb = new Uint8Array(W * H);

  /* ---------- drawing into the framebuffer ---------- */

  function clear() { fb.fill(0); }

  function px(x, y, v) {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    fb[y * W + x] = v === undefined ? 1 : v;
  }

  function rect(x, y, w, h, v) {
    for (var j = y; j < y + h; j++) for (var i = x; i < x + w; i++) px(i, j, v);
  }

  /* dashed: one dot in three. Sides of 3k+1 dots then get a dot in every corner
     (the playfield border is 94 x 55, so its dots also line up with the 3x3 cells) */
  function frame(x, y, w, h, v, dashed) {
    for (var i = 0; i < w; i++) {
      if (!dashed || i % 3 === 0) { px(x + i, y, v); px(x + i, y + h - 1, v); }
    }
    for (var j = 0; j < h; j++) {
      if (!dashed || j % 3 === 0) { px(x, y + j, v); px(x + w - 1, y + j, v); }
    }
  }

  /* sprite: array of strings, '1' = dot */
  function sprite(rows, x, y, v) {
    for (var j = 0; j < rows.length; j++)
      for (var i = 0; i < rows[j].length; i++)
        if (rows[j].charAt(i) === '1') px(x + i, y + j, v);
  }

  /* ---------- 3x5 font ----------
   * rows separated by "/". A leading "^" means the glyph starts one row
   * above the baseline box (room for Turkish dots and breves).
   */
  var SRC = {
    'A': '010/101/111/101/101', 'B': '110/101/110/101/110', 'C': '011/100/100/100/011',
    'D': '110/101/101/101/110', 'E': '111/100/110/100/111', 'F': '111/100/110/100/100',
    'G': '011/100/101/101/011', 'H': '101/101/111/101/101', 'I': '111/010/010/010/111',
    'J': '001/001/001/101/010', 'K': '1001/1010/1100/1010/1001', 'L': '100/100/100/100/111',
    'M': '10001/11011/10101/10001/10001', 'N': '1001/1101/1011/1001/1001', 'O': '010/101/101/101/010',
    'P': '110/101/110/100/100', 'Q': '010/101/101/110/011', 'R': '110/101/110/101/101',
    'S': '011/100/010/001/110', 'T': '111/010/010/010/010', 'U': '101/101/101/101/111',
    'V': '101/101/101/101/010', 'W': '10001/10001/10101/11011/10001', 'X': '101/101/010/101/101',
    'Y': '101/101/010/010/010', 'Z': '111/001/010/100/111',
    // Turkish
    'Ç': '011/100/100/100/011/010', 'Ş': '011/100/010/001/110/010',
    'Ö': '^101/000/111/101/101/111', 'Ü': '^101/000/101/101/101/111',
    'İ': '^010/000/111/010/010/111', 'Ğ': '^111/000/011/100/101/011',
    // digits
    '0': '111/101/101/101/111', '1': '010/110/010/010/111', '2': '110/001/010/100/111',
    '3': '110/001/010/001/110', '4': '101/101/111/001/001', '5': '111/100/110/001/110',
    '6': '011/100/110/101/010', '7': '111/001/010/010/010', '8': '010/101/010/101/010',
    '9': '010/101/011/001/110',
    // punctuation
    ' ': '00/00/00/00/00', ':': '0/1/0/1/0', '.': '0/0/0/0/1', '!': '1/1/1/0/1',
    "'": '1/1/0/0/0', ',': '00/00/00/01/10', '-': '000/000/111/000/000',
    '+': '000/010/111/010/000', '/': '001/001/010/100/100', '?': '110/001/010/000/010',
    '(': '01/10/10/10/01', ')': '10/01/01/01/10', '<': '001/010/100/010/001',
    '>': '100/010/001/010/100', '*': '000/101/010/101/000', '#': '101/111/101/111/101'
  };

  var FONT = {};
  Object.keys(SRC).forEach(function (ch) {
    var s = SRC[ch], y0 = 0;
    if (s.charAt(0) === '^') { y0 = -1; s = s.slice(1); }
    var rows = s.split('/');
    FONT[ch] = { y0: y0, rows: rows, w: rows[0].length };
  });

  function glyph(ch) {
    return FONT[ch] || FONT[ch.toLocaleUpperCase('tr')] || FONT['?'];
  }

  function textWidth(str, scale) {
    scale = scale || 1;
    var w = 0;
    for (var i = 0; i < str.length; i++) w += (glyph(str.charAt(i)).w + 1) * scale;
    return Math.max(0, w - scale);
  }

  /* text(str, x, y, {scale, align: 'left'|'center'|'right', v}) - y is the top of the 5-row box */
  function text(str, x, y, opt) {
    opt = opt || {};
    var s = opt.scale || 1, v = opt.v === undefined ? 1 : opt.v;
    if (opt.align === 'center') x = Math.round(x - textWidth(str, s) / 2);
    else if (opt.align === 'right') x = x - textWidth(str, s);
    for (var i = 0; i < str.length; i++) {
      var g = glyph(str.charAt(i));
      for (var j = 0; j < g.rows.length; j++)
        for (var k = 0; k < g.w; k++)
          if (g.rows[j].charAt(k) === '1') rect(x + k * s, y + (g.y0 + j) * s, s, s, v);
      x += (g.w + 1) * s;
    }
  }

  /* ---------- renderer ---------- */

  function Renderer(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.level = new Float32Array(W * H); // displayed darkness of each dot, 0..1
    this.pitch = 0;
    this.grid = null;
    this.dirty = true;
    this.fadeOut = 7;  // dots per second fading (lower = more ghosting)
    this.quick = 0;    // ms of faster fading after a screen change
  }

  /* fit the canvas into a box of cssW x cssH using a whole number of device pixels per dot */
  Renderer.prototype.resize = function (cssW, cssH, dpr) {
    dpr = dpr || 1;
    var p = Math.max(1, Math.floor(Math.min(cssW * dpr / W, cssH * dpr / H)));
    if (p === this.pitch && this.dpr === dpr) return;
    this.pitch = p; this.dpr = dpr;
    var c = this.canvas;
    c.width = W * p; c.height = H * p;
    c.style.width = (W * p / dpr) + 'px';
    c.style.height = (H * p / dpr) + 'px';
    this.gap = p >= 3 ? Math.max(1, Math.round(p * 0.13)) : 0;
    this.shadow = p >= 3 ? Math.max(1, Math.round(p * 0.28)) : 0;

    // pre-render the faint grid of unlit cells
    var g = document.createElement('canvas');
    g.width = c.width; g.height = c.height;
    var gx = g.getContext('2d'), d = p - this.gap;
    gx.fillStyle = 'rgba(28, 48, 14, 0.075)';
    for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) gx.fillRect(x * p, y * p, d, d);
    this.grid = g;
    this.dirty = true;
  };

  /* draw the current framebuffer; dt in ms */
  Renderer.prototype.draw = function (dt) {
    if (!this.pitch) return;
    var L = this.level, n = W * H, changed = this.dirty;
    var up = Math.min(1, dt / 28), down = this.fadeOut * dt / 1000;
    if (this.quick > 0) { down *= 3; this.quick -= dt; }
    for (var i = 0; i < n; i++) {
      var t = fb[i], l = L[i];
      if (t && l < 1) { l = l + (1 - l) * up; if (l > 0.985) l = 1; L[i] = l; changed = true; }
      else if (!t && l > 0) { l -= down; if (l < 0.02) l = 0; L[i] = l; changed = true; }
    }
    if (!changed) return;
    this.dirty = false;

    var ctx = this.ctx, p = this.pitch, d = p - this.gap, so = this.shadow;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.drawImage(this.grid, 0, 0);

    // group dots into 10 darkness buckets, one path per bucket
    var buckets = [[], [], [], [], [], [], [], [], [], []];
    for (var k = 0; k < n; k++) {
      if (L[k] > 0) buckets[Math.min(9, Math.round(L[k] * 9))].push(k);
    }
    // with few device pixels per dot the gaps would swamp inverted text,
    // so lit neighbours are joined; on dense screens every dot stays separate
    var merge = p <= 5;
    for (var pass = 0; pass < 2; pass++) {
      var off = pass === 0 ? so : 0;
      if (pass === 0 && !so) continue;
      ctx.fillStyle = pass === 0 ? '#2a3d16' : '#1b2810';
      for (var b = 1; b < 10; b++) {
        var list = buckets[b];
        if (!list.length) continue;
        ctx.globalAlpha = pass === 0 ? b / 9 * 0.16 : 0.12 + b / 9 * 0.8;
        ctx.beginPath();
        for (var m = 0; m < list.length; m++) {
          var idx = list[m], x = idx % W, y = (idx / W) | 0, w = d, h = d;
          if (merge && pass === 1) {
            if (x < W - 1 && L[idx + 1] > 0.5) w = p;
            if (y < H - 1 && L[idx + W] > 0.5) h = p;
          }
          ctx.rect(x * p + off, y * p + off, w, h);
        }
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  };

  /* a whole new screen: let the old one fade out faster than single dots do */
  Renderer.prototype.cut = function () { this.quick = 160; };

  /* skip the fade: show the framebuffer exactly (used for still screenshots) */
  Renderer.prototype.settle = function () {
    for (var i = 0; i < W * H; i++) this.level[i] = fb[i];
    this.dirty = true;
  };

  global.YilanLCD = {
    W: W, H: H, fb: fb,
    clear: clear, px: px, rect: rect, frame: frame, sprite: sprite,
    text: text, textWidth: textWidth, Renderer: Renderer
  };
})(window);
