/*
 * game.js - Yılan: a keypad-phone style Snake.
 * Game rules, screens, input (keys, on-screen keypad, swipe), beeps and TR/EN texts.
 */
(function () {
  'use strict';

  var LCD = window.YilanLCD;
  var GW = 30, GH = 17, CELL = 3, OX = 3, OY = 10; // playfield: 30x17 cells of 3x3 dots
  var BONUS_TICKS = 25;

  function $(s) { return document.querySelector(s); }
  function $$(s) { return Array.prototype.slice.call(document.querySelectorAll(s)); }

  var motionQuery = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  function reducedMotion() { return !!(motionQuery && motionQuery.matches); }

  /* ---------- storage (may be unavailable: private mode, file://, quotas) ---------- */

  var store = {
    get: function (k, d) {
      try { var v = window.localStorage.getItem('yilan.' + k); return v === null ? d : JSON.parse(v); }
      catch (e) { return d; }
    },
    set: function (k, v) {
      try { window.localStorage.setItem('yilan.' + k, JSON.stringify(v)); } catch (e) { /* ignore */ }
    }
  };
  function asBool(v, d) { return typeof v === 'boolean' ? v : d; }
  function asScore(v) { v = Number(v); return isFinite(v) && v > 0 ? Math.floor(v) : 0; }

  var settings = {
    sound: asBool(store.get('sound', true), true),
    walls: asBool(store.get('walls', false), false),
    lang: store.get('lang', 'tr') === 'en' ? 'en' : 'tr'
  };
  var best = { open: asScore(store.get('best.open', 0)), walls: asScore(store.get('best.walls', 0)) };
  function bestKey() { return settings.walls ? 'walls' : 'open'; }

  /* ---------- random (?seed=123 makes it repeatable, used by the screenshot script) ---------- */

  var rand = Math.random;
  var seedMatch = /[?&]seed=(\d+)/.exec(window.location.search);
  if (seedMatch) {
    var s0 = Number(seedMatch[1]) >>> 0;
    rand = function () { // mulberry32
      s0 = (s0 + 0x6D2B79F5) >>> 0;
      var t = s0;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function randInt(n) { return Math.floor(rand() * n); }

  /* ---------- texts ---------- */

  var TXT = {
    tr: {
      lcd: {
        title: 'YILAN', newGame: 'YENİ OYUN', walls: 'DUVAR', wallsOn: 'VAR', wallsOff: 'YOK',
        sound: 'SES', on: 'AÇIK', off: 'KAPALI', best: 'REKOR', paused: 'DURAKLATILDI',
        resume: '5 DEVAM', menu: '0 MENÜ', over: 'OYUN BİTTİ', win: 'TEBRİKLER!',
        score: 'SKOR', record: 'YENİ REKOR!', again: '5 TEKRAR'
      },
      ui: {
        docTitle: 'Yılan · tuşlu telefon tarzında yılan oyunu',
        hintKeys: 'Ok tuşları / WASD / 2 4 6 8: yön · 5 ya da Boşluk: başlat, duraklat · * duvar · # ses · 0 menü',
        hintTouch: 'Ekranda kaydır ya da tuşlara bas · 5: başlat / duraklat',
        source: 'kaynak kodu', sound: 'Ses', langBtn: 'EN', langAria: 'Switch to English',
        aSound: 'Ses', aUp: 'Yukarı (2)', aDown: 'Aşağı (8)', aLeft: 'Sol (4)', aRight: 'Sağ (6)',
        aOk: 'Başlat / duraklat (5)', aMenu: 'Menü (0)', aWalls: 'Duvarları aç / kapat (*)',
        aSoundKey: 'Sesi aç / kapat (#)', aSoftL: 'Menü', aSoftR: 'Ses', aNav: 'Tamam',
        screen: 'Oyun ekranı'
      },
      say: {
        menu: 'Menü. Başlamak için 5 ya da Boşluk.', start: 'Oyun başladı.', pause: 'Duraklatıldı.',
        over: 'Oyun bitti. Skor {s}.', record: 'Yeni rekor!', win: 'Tebrikler, tahta doldu! Skor {s}.',
        wallsOn: 'Duvarlar açık.', wallsOff: 'Duvarlar kapalı.', soundOn: 'Ses açık.', soundOff: 'Ses kapalı.',
        stMenu: 'menü', stPlay: 'oynanıyor, skor {s}', stPause: 'duraklatıldı, skor {s}', stOver: 'oyun bitti, skor {s}'
      }
    },
    en: {
      lcd: {
        title: 'SNAKE', newGame: 'NEW GAME', walls: 'WALLS', wallsOn: 'ON', wallsOff: 'OFF',
        sound: 'SOUND', on: 'ON', off: 'OFF', best: 'BEST', paused: 'PAUSED',
        resume: '5 RESUME', menu: '0 MENU', over: 'GAME OVER', win: 'YOU WIN!',
        score: 'SCORE', record: 'NEW RECORD!', again: '5 AGAIN'
      },
      ui: {
        docTitle: 'Yılan · a Snake game in old keypad phone style',
        hintKeys: 'Arrow keys / WASD / 2 4 6 8: move · 5 or Space: start, pause · * walls · # sound · 0 menu',
        hintTouch: 'Swipe on the screen or press the keys · 5: start / pause',
        source: 'source code', sound: 'Sound', langBtn: 'TR', langAria: 'Türkçeye geç',
        aSound: 'Sound', aUp: 'Up (2)', aDown: 'Down (8)', aLeft: 'Left (4)', aRight: 'Right (6)',
        aOk: 'Start / pause (5)', aMenu: 'Menu (0)', aWalls: 'Toggle walls (*)',
        aSoundKey: 'Toggle sound (#)', aSoftL: 'Menu', aSoftR: 'Sound', aNav: 'OK',
        screen: 'Game screen'
      },
      say: {
        menu: 'Menu. Press 5 or Space to start.', start: 'Game started.', pause: 'Paused.',
        over: 'Game over. Score {s}.', record: 'New record!', win: 'You filled the board! Score {s}.',
        wallsOn: 'Walls on.', wallsOff: 'Walls off.', soundOn: 'Sound on.', soundOff: 'Sound off.',
        stMenu: 'menu', stPlay: 'playing, score {s}', stPause: 'paused, score {s}', stOver: 'game over, score {s}'
      }
    }
  };
  function lcdText() { return TXT[settings.lang].lcd; }
  function fill(str) { return str.replace('{s}', String(G.score)); }

  /* ---------- sound: short square-wave beeps ---------- */

  var audio = (function () {
    var ac = null;
    function unlock() { // must run inside a user gesture
      if (!ac) {
        var Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return;
        try { ac = new Ctx(); } catch (e) { return; }
      }
      if (ac.state === 'suspended') { try { ac.resume(); } catch (e) { /* ignore */ } }
    }
    function tone(freq, dur, delay, vol) {
      if (!ac || !settings.sound) return;
      try {
        var t = ac.currentTime + (delay || 0), peak = 0.045 * (vol || 1);
        var o = ac.createOscillator(), g = ac.createGain();
        o.type = 'square';
        o.frequency.setValueAtTime(freq, t);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(peak, t + 0.004);
        g.gain.setValueAtTime(peak, t + Math.max(0.005, dur - 0.012));
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g); g.connect(ac.destination);
        o.start(t); o.stop(t + dur + 0.02);
      } catch (e) { /* ignore */ }
    }
    function seq(freqs, step, dur, vol, delay) {
      for (var i = 0; i < freqs.length; i++) tone(freqs[i], dur, (delay || 0) + i * step, vol);
    }
    return { unlock: unlock, tone: tone, seq: seq };
  })();

  var sfx = {
    key: function () { audio.tone(1400, 0.035, 0, 0.35); },
    eat: function () { audio.tone(1046, 0.05, 0, 0.8); },
    bonusShow: function () { audio.seq([1568, 2093], 0.06, 0.04, 0.5); },
    bonus: function () { audio.seq([1175, 1568, 2093], 0.055, 0.05, 0.8); },
    start: function () { audio.seq([784, 1046], 0.08, 0.07, 0.7); },
    die: function () { audio.seq([392, 330, 262, 196], 0.13, 0.12, 0.9); },
    record: function () { audio.seq([1046, 1318, 1568, 2093], 0.09, 0.08, 0.7, 0.1); },
    toggle: function () { audio.tone(1760, 0.05, 0, 0.5); }
  };

  function buzz(ms) {
    if (!settings.sound) return;
    try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { /* ignore */ }
  }

  /* ---------- game state ---------- */

  var MENU = ['new', 'walls', 'sound'];
  var DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

  var G = {
    mode: 'menu',  // menu | play | pause | dying | over
    sel: 0, t: 0, modeT: 0,
    snake: [], dir: [1, 0], queue: [],
    food: null, bonus: null,
    eaten: 0, score: 0, acc: 0, step: 150,
    newBest: false, won: false
  };

  function setMode(m) { G.mode = m; G.modeT = 0; display.cut(); updateAria(); }
  function speed(eaten) { return Math.max(60, 150 - eaten * 3); } // ms per step

  function isSnake(x, y, skipTail) {
    var n = G.snake.length - (skipTail ? 1 : 0);
    for (var i = 0; i < n; i++) if (G.snake[i][0] === x && G.snake[i][1] === y) return true;
    return false;
  }
  function isBonus(x, y) {
    var b = G.bonus;
    return !!b && b.y === y && (b.x === x || b.x + 1 === x);
  }
  function freeCells(width) {
    var out = [];
    for (var y = 0; y < GH; y++) {
      for (var x = 0; x + width <= GW; x++) {
        var ok = true;
        for (var k = 0; k < width && ok; k++) {
          var cx = x + k;
          if (isSnake(cx, y) || isBonus(cx, y) || (G.food && G.food[0] === cx && G.food[1] === y)) ok = false;
        }
        if (ok) out.push([x, y]);
      }
    }
    return out;
  }
  function placeFood() {
    G.food = null;
    var free = freeCells(1);
    if (!free.length) return false;
    G.food = free[randInt(free.length)];
    return true;
  }
  function placeBonus() {
    var free = freeCells(2);
    if (!free.length) return;
    var c = free[randInt(free.length)];
    G.bonus = { x: c[0], y: c[1], left: BONUS_TICKS, kind: Math.floor(G.eaten / 5) % BUGS.length };
    sfx.bonusShow();
  }

  function newGame() {
    var y = Math.floor(GH / 2);
    G.snake = [[8, y], [7, y], [6, y], [5, y]];
    G.dir = [1, 0]; G.queue = [];
    G.eaten = 0; G.score = 0; G.acc = 0; G.step = speed(0);
    G.bonus = null; G.food = null; G.newBest = false; G.won = false;
    placeFood();
    setMode('play');
    sfx.start();
    say('start');
  }

  function turn(d) {
    var last = G.queue.length ? G.queue[G.queue.length - 1] : G.dir;
    if ((d[0] === last[0] && d[1] === last[1]) || (d[0] === -last[0] && d[1] === -last[1])) return;
    if (G.queue.length < 2) G.queue.push(d);
  }

  function tick() {
    if (G.queue.length) G.dir = G.queue.shift();
    var head = G.snake[0], nx = head[0] + G.dir[0], ny = head[1] + G.dir[1];
    if (nx < 0 || ny < 0 || nx >= GW || ny >= GH) {
      if (settings.walls) return die();
      nx = (nx + GW) % GW; ny = (ny + GH) % GH;
    }
    var eat = !!G.food && G.food[0] === nx && G.food[1] === ny;
    if (isSnake(nx, ny, !eat)) return die();
    G.snake.unshift([nx, ny]);
    if (eat) {
      G.eaten++;
      G.score += 5;
      G.step = speed(G.eaten);
      sfx.eat();
      if (G.eaten % 5 === 0 && !G.bonus) placeBonus();
      if (!placeFood()) return win();
      updateAria();
    } else {
      G.snake.pop();
    }
    if (G.bonus) {
      if (isBonus(nx, ny)) {
        G.score += 10 + G.bonus.left * 2;
        G.bonus = null;
        sfx.bonus();
        updateAria();
      } else if (--G.bonus.left <= 0) {
        G.bonus = null;
      }
    }
  }

  function saveBest() {
    var k = bestKey();
    if (G.score > best[k]) { best[k] = G.score; G.newBest = true; store.set('best.' + k, G.score); }
  }
  function die() { saveBest(); setMode('dying'); sfx.die(); buzz(120); }
  function win() { G.won = true; saveBest(); setMode('over'); sfx.record(); say('win'); }

  function pause() { if (G.mode === 'play') { setMode('pause'); say('pause'); } }
  function resume() { G.acc = 0; setMode('play'); }
  function toMenu() { if (G.mode === 'pause') saveBest(); G.sel = 0; setMode('menu'); say('menu'); }

  function toggleWalls() {
    settings.walls = !settings.walls;
    store.set('walls', settings.walls);
    sfx.key();
    say(settings.walls ? 'wallsOn' : 'wallsOff');
  }
  function toggleSound() {
    settings.sound = !settings.sound;
    store.set('sound', settings.sound);
    if (settings.sound) sfx.toggle();
    updateSoundUI();
    say(settings.sound ? 'soundOn' : 'soundOff');
  }

  function update(dt) {
    G.t += dt; G.modeT += dt;
    if (G.mode === 'play') {
      G.acc += dt;
      var guard = 0;
      while (G.acc >= G.step && G.mode === 'play' && guard++ < 4) { G.acc -= G.step; tick(); }
      if (guard >= 4) G.acc = 0;
    } else if (G.mode === 'dying' && G.modeT >= (reducedMotion() ? 450 : 1150)) {
      setMode('over');
      say('over');
      if (G.newBest) { sfx.record(); say('record', true); }
    }
  }

  /* ---------- drawing ---------- */

  var BUGS = [
    ['101101', '011110', '101101'], // beetle
    ['011101', '101111', '011101'], // fish
    ['011110', '101101', '010010']  // saucer
  ];
  var CROWN = ['10101', '11111', '11111'];

  function pad(n, w) { n = String(n); while (n.length < (w || 4)) n = '0' + n; return n; }

  function link(a, b) { // unit step from cell a to neighbour b (works across the wrap)
    var dx = b[0] - a[0], dy = b[1] - a[1];
    if (dx > 1) dx = -1; else if (dx < -1) dx = 1;
    if (dy > 1) dy = -1; else if (dy < -1) dy = 1;
    return [dx, dy];
  }

  /* one 3x3 snake piece. head: f = facing. tail: f = direction to the body. body: f, g = links to both neighbours */
  function piece(x, y, kind, f, g, mouth) {
    if (kind === 'tail') {
      // taper: full edge next to the body, a single dot in the middle
      if (f[0]) { LCD.rect(x + 1 + f[0], y, 1, 3, 1); LCD.px(x + 1, y + 1, 1); }
      else { LCD.rect(x, y + 1 + f[1], 3, 1, 1); LCD.px(x + 1, y + 1, 1); }
      return;
    }
    LCD.rect(x, y, 3, 3, 1);
    if (kind === 'head') {
      if (mouth) LCD.px(x + 1 + f[0], y + 1 + f[1], 0);
      else if (f[0]) { LCD.px(x + 1 + f[0], y, 0); LCD.px(x + 1 + f[0], y + 2, 0); }
      else { LCD.px(x, y + 1 + f[1], 0); LCD.px(x + 2, y + 1 + f[1], 0); }
    } else if (f[0] * g[0] + f[1] * g[1] === 0) {
      LCD.px(x + 1 - f[0] - g[0], y + 1 - f[1] - g[1], 0); // round the outer corner of a bend
    }
  }

  function drawFood(c) {
    var x = OX + c[0] * CELL, y = OY + c[1] * CELL;
    LCD.px(x + 1, y); LCD.px(x, y + 1); LCD.px(x + 2, y + 1); LCD.px(x + 1, y + 2);
  }

  function drawSnake() {
    var s = G.snake, n = s.length;
    var next = G.queue[0] || G.dir;
    var ax = s[0][0] + next[0], ay = s[0][1] + next[1];
    if (!settings.walls) { ax = (ax + GW) % GW; ay = (ay + GH) % GH; }
    var mouth = G.mode === 'play' && ((G.food && G.food[0] === ax && G.food[1] === ay) || isBonus(ax, ay));
    for (var i = 0; i < n; i++) {
      var x = OX + s[i][0] * CELL, y = OY + s[i][1] * CELL;
      if (i === 0) piece(x, y, 'head', n > 1 ? link(s[1], s[0]) : G.dir, null, mouth);
      else if (i === n - 1) piece(x, y, 'tail', link(s[i], s[i - 1]));
      else piece(x, y, 'body', link(s[i], s[i - 1]), link(s[i], s[i + 1]));
    }
  }

  function drawBar() {
    LCD.rect(0, 0, LCD.W, 7, 1);
    LCD.text(pad(G.score), 2, 1, { v: 0 });
    var b = pad(Math.max(best[bestKey()], G.score));
    LCD.text(b, 94, 1, { v: 0, align: 'right' });
    LCD.sprite(CROWN, 94 - LCD.textWidth(b) - 7, 2, 0);
    if (G.bonus) {
      LCD.sprite(BUGS[G.bonus.kind], 38, 2, 0);
      LCD.text(pad(G.bonus.left, 2), 47, 1, { v: 0 });
    }
  }

  function drawField(showSnake) {
    LCD.frame(1, 8, 94, 55, 1, !settings.walls); // dotted border = no walls, the snake wraps around
    if (G.food) drawFood(G.food);
    if (G.bonus) LCD.sprite(BUGS[G.bonus.kind], OX + G.bonus.x * CELL, OY + G.bonus.y * CELL, 1);
    if (showSnake) drawSnake();
  }

  /* centered dialog box; first line is a dark title strip */
  function dialog(lines) {
    var w = 0;
    for (var i = 0; i < lines.length; i++) w = Math.max(w, LCD.textWidth(lines[i]));
    w = Math.max(56, w + 10); if (w % 2) w++;
    var h = lines.length * 8 + 4, x = 48 - w / 2, y = OY + Math.floor((51 - h) / 2);
    LCD.rect(x - 1, y - 1, w + 2, h + 2, 0);
    LCD.frame(x, y, w, h, 1);
    LCD.rect(x + 1, y + 1, w - 2, 8, 1);
    for (var j = 0; j < lines.length; j++) {
      if (lines[j]) LCD.text(lines[j], 48, y + 3 + j * 8 + (j ? 1 : 0), { align: 'center', v: j ? 1 : 0 });
    }
  }

  function menuLabel(id) {
    var T = lcdText();
    if (id === 'new') return T.newGame;
    if (id === 'walls') return T.walls + ': ' + (settings.walls ? T.wallsOn : T.wallsOff);
    return T.sound + ': ' + (settings.sound ? T.on : T.off);
  }

  /* a little snake crawling under the title, chasing food */
  function drawCrawler(y) {
    var n = 32, len = 6;
    var pos = reducedMotion() ? 21 : Math.floor(G.t / 140) % n;
    var food = Math.floor(pos / 16) * 16 + 12;
    if (pos >= food) food += 16;
    food %= n;
    LCD.px(food * 3 + 1, y); LCD.px(food * 3, y + 1); LCD.px(food * 3 + 2, y + 1); LCD.px(food * 3 + 1, y + 2);
    for (var i = len - 1; i >= 0; i--) {
      var c = ((pos - i) % n + n) % n, x = c * 3;
      if (i === 0) piece(x, y, 'head', [1, 0], null, (pos + 1) % n === food);
      else if (i === len - 1) piece(x, y, 'tail', [1, 0]);
      else piece(x, y, 'body', [1, 0], [-1, 0]);
    }
  }

  function drawMenu() {
    var T = lcdText();
    LCD.text(T.title, 48, 3, { scale: 2, align: 'center' });
    drawCrawler(16);
    for (var i = 0; i < MENU.length; i++) {
      var y = 24 + i * 9, on = i === G.sel;
      if (on) LCD.rect(2, y - 2, 92, 9, 1);
      LCD.text(menuLabel(MENU[i]), 6, y, { v: on ? 0 : 1 });
    }
    var line = T.best + ' ' + pad(best[bestKey()]);
    var w = LCD.textWidth(line) + 7, x = 48 - Math.floor(w / 2);
    LCD.sprite(CROWN, x, 56, 1);
    LCD.text(line, x + 7, 55);
  }

  function compose() {
    LCD.clear();
    if (G.mode === 'menu') { drawMenu(); return; }
    var T = lcdText();
    drawBar();
    var show = G.mode !== 'dying' || reducedMotion() || Math.floor(G.modeT / 140) % 2 === 1;
    drawField(show);
    if (G.mode === 'pause') dialog([T.paused, T.resume, T.menu]);
    else if (G.mode === 'over') {
      var blink = reducedMotion() || Math.floor(G.modeT / 400) % 2 === 0;
      dialog([
        G.won ? T.win : T.over,
        T.score + ' ' + pad(G.score),
        G.newBest ? (blink ? T.record : '') : null,
        T.again + '  ' + T.menu
      ].filter(function (l) { return l !== null; }));
    }
  }

  /* ---------- input ---------- */

  function act(a) {
    audio.unlock();
    switch (G.mode) {
      case 'menu':
        if (a === 'up' || a === 'down') { G.sel = (G.sel + (a === 'up' ? -1 : 1) + MENU.length) % MENU.length; sfx.key(); }
        else if (a === 'ok' || ((a === 'left' || a === 'right') && MENU[G.sel] !== 'new')) {
          var item = MENU[G.sel];
          if (item === 'new') newGame();
          else if (item === 'walls') toggleWalls();
          else toggleSound();
        }
        else if (a === 'walls') toggleWalls();
        else if (a === 'sound') toggleSound();
        break;
      case 'play':
        if (DIRS[a]) turn(DIRS[a]);
        else if (a === 'ok' || a === 'menu') pause();
        else if (a === 'sound') toggleSound();
        break;
      case 'pause':
        if (a === 'ok') resume();
        else if (a === 'menu') toMenu();
        else if (a === 'sound') toggleSound();
        break;
      case 'over':
        if (G.modeT < 350) break; // don't restart by accident right after dying
        if (a === 'ok') newGame();
        else if (a === 'menu') toMenu();
        else if (a === 'sound') toggleSound();
        break;
    }
  }

  var KEYS = {
    ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
    ' ': 'ok', Enter: 'ok', p: 'ok', P: 'ok', Escape: 'menu', Backspace: 'menu',
    '*': 'walls', '#': 'sound', m: 'sound', M: 'sound'
  };
  var CODES = {
    KeyW: 'up', KeyA: 'left', KeyS: 'down', KeyD: 'right',
    Digit2: 'up', Digit8: 'down', Digit4: 'left', Digit6: 'right', Digit5: 'ok', Digit0: 'menu',
    Numpad8: 'up', Numpad2: 'down', Numpad4: 'left', Numpad6: 'right', Numpad5: 'ok', Numpad0: 'menu',
    NumpadMultiply: 'walls'
  };

  function flashKey(a) {
    var el = document.querySelector('.keypad [data-act="' + a + '"]');
    if (!el) return;
    el.classList.add('is-down');
    setTimeout(function () { el.classList.remove('is-down'); }, 110);
  }

  document.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    var a = KEYS[e.key] || CODES[e.code];
    if (!a) return;
    var tag = e.target && e.target.tagName;
    if ((tag === 'BUTTON' || tag === 'A') && (e.key === ' ' || e.key === 'Enter')) return; // let the focused control act
    e.preventDefault();
    if (e.repeat && !DIRS[a]) return;
    flashKey(a);
    act(a);
  });

  // on-screen keys: react on press (no click delay), keep focus where it is
  $$('.phone .key, .phone .soft, .phone .navkey').forEach(function (el) {
    var a = el.getAttribute('data-act');
    el.addEventListener('pointerdown', function (e) {
      if (e.button > 0) return;
      e.preventDefault();
      el.classList.add('is-down');
      if (a) act(a);
      else { audio.unlock(); sfx.key(); }
    });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (ev) {
      el.addEventListener(ev, function () { el.classList.remove('is-down'); });
    });
    el.addEventListener('mousedown', function (e) { e.preventDefault(); });
    if (el.tagName === 'BUTTON') {
      el.addEventListener('click', function (e) { if (e.detail === 0 && a) act(a); }); // keyboard activation
    }
  });

  // swipe anywhere outside the buttons; tap on the screen = 5
  var stage = $('#stage'), swipe = null;
  stage.addEventListener('pointerdown', function (e) {
    if (e.target.closest('button, a, .key')) return;
    audio.unlock();
    swipe = { id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now(), moved: false };
  });
  stage.addEventListener('pointermove', function (e) {
    if (!swipe || e.pointerId !== swipe.id) return;
    var dx = e.clientX - swipe.x, dy = e.clientY - swipe.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 22) return;
    act(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
    swipe.x = e.clientX; swipe.y = e.clientY; swipe.moved = true;
  });
  stage.addEventListener('pointerup', function (e) {
    if (!swipe || e.pointerId !== swipe.id) return;
    var tap = !swipe.moved && Math.abs(e.clientX - swipe.x0) + Math.abs(e.clientY - swipe.y0) < 12 &&
      performance.now() - swipe.t < 400;
    if (tap && e.target.closest('.glass') && G.mode !== 'play') act('ok');
    swipe = null;
  });
  stage.addEventListener('pointercancel', function () { swipe = null; });

  // toolbar
  var soundBtn = $('#btn-sound'), langBtn = $('#btn-lang');
  soundBtn.addEventListener('click', function (e) {
    audio.unlock();
    toggleSound();
    if (e.detail) soundBtn.blur(); // after a mouse click, Space should go back to the game
  });
  langBtn.addEventListener('click', function (e) {
    audio.unlock();
    settings.lang = settings.lang === 'tr' ? 'en' : 'tr';
    store.set('lang', settings.lang);
    applyLang();
    if (e.detail) langBtn.blur();
  });

  document.addEventListener('visibilitychange', function () { if (document.hidden) pause(); });
  window.addEventListener('blur', pause);

  /* ---------- page texts & accessibility ---------- */

  var live = $('#live'), canvas = $('#lcd');
  function say(key, append) {
    var s = fill(TXT[settings.lang].say[key]);
    live.textContent = append ? live.textContent + ' ' + s : s;
  }
  function updateAria() {
    var S = TXT[settings.lang].say, st;
    if (G.mode === 'menu') st = S.stMenu;
    else if (G.mode === 'play') st = S.stPlay;
    else if (G.mode === 'pause') st = S.stPause;
    else st = S.stOver;
    canvas.setAttribute('aria-label', TXT[settings.lang].ui.screen + ': ' + fill(st));
  }
  function updateSoundUI() {
    soundBtn.setAttribute('aria-pressed', settings.sound ? 'true' : 'false');
  }
  function applyLang() {
    var U = TXT[settings.lang].ui;
    document.documentElement.lang = settings.lang;
    document.title = U.docTitle;
    $$('[data-t]').forEach(function (el) { el.textContent = U[el.getAttribute('data-t')]; });
    $$('[data-t-aria]').forEach(function (el) { el.setAttribute('aria-label', U[el.getAttribute('data-t-aria')]); });
    langBtn.textContent = U.langBtn;
    langBtn.setAttribute('aria-label', U.langAria);
    langBtn.setAttribute('lang', settings.lang === 'tr' ? 'en' : 'tr');
    updateAria();
    updateSoundUI();
  }

  /* ---------- screen size & main loop ---------- */

  var glass = $('#glass'), display = new LCD.Renderer(canvas);
  function fit() {
    var r = glass.getBoundingClientRect();
    display.resize(r.width * 0.96, r.height * 0.96, window.devicePixelRatio || 1);
  }
  window.addEventListener('resize', fit);
  if (window.ResizeObserver) new ResizeObserver(fit).observe(glass);

  var last = performance.now(), manual = false;
  function frame(dt) { update(dt); compose(); display.draw(dt); }
  function loop(now) {
    var dt = Math.min(100, Math.max(0, now - last));
    last = now;
    if (!manual) frame(dt);
    window.requestAnimationFrame(loop);
  }

  applyLang();
  fit();
  compose();
  display.settle();
  display.draw(0);
  window.requestAnimationFrame(loop);

  /* small hook for tools/check.py: step the game by hand to capture frames */
  window.yilan = {
    manual: function (on) { manual = !!on; last = performance.now(); },
    advance: function (ms, fps) {
      var stepMs = 1000 / (fps || 60);
      for (var t = 0; t < ms; t += stepMs) frame(Math.min(stepMs, ms - t));
    },
    settle: function () { compose(); display.settle(); display.draw(0); },
    press: act,
    state: function () {
      return { mode: G.mode, score: G.score, eaten: G.eaten, snake: G.snake, dir: G.dir, queue: G.queue,
        food: G.food, bonus: G.bonus, grid: [GW, GH], walls: settings.walls, sound: settings.sound,
        lang: settings.lang, pitch: display.pitch };
    }
  };
})();
