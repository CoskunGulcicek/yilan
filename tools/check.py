#!/usr/bin/env python3
"""Smoke test for Yılan in headless Chrome (Playwright for Python).

    python3 tools/check.py              # run the checks, screenshots go to /tmp/yilan-shots
    python3 tools/check.py --preview    # also rebuild docs/preview.png and docs/preview.gif

Set CHROME=/path/to/chrome to use an installed browser instead of Playwright's own.
The GIF needs ffmpeg on PATH.
"""
import functools
import http.server
import os
import shutil
import subprocess
import sys
import tempfile
import threading

from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SHOTS = os.environ.get("SHOTS", "/tmp/yilan-shots")
CHROME = os.environ.get("CHROME")

# steers the snake to the food with a breadth-first search; used only by this test
AUTOPILOT = """(chase) => {
  const s = yilan.state();
  if (s.mode !== 'play') return null;
  const [W, H] = s.grid, wrap = !s.walls, body = new Set();
  s.snake.slice(0, -1).forEach(c => body.add(c[0] + ',' + c[1]));
  const D = {ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0]};
  const step = (c, d) => {
    let x = c[0] + d[0], y = c[1] + d[1];
    if (wrap) { x = (x + W) % W; y = (y + H) % H; }
    else if (x < 0 || y < 0 || x >= W || y >= H) return null;
    return body.has(x + ',' + y) ? null : [x, y];
  };
  const cur = s.queue.length ? s.queue[s.queue.length - 1] : s.dir;
  const head = s.snake[0], seen = new Set([head + '']), q = [];
  for (const k in D) {
    const d = D[k];
    if (d[0] === -cur[0] && d[1] === -cur[1]) continue;
    const n = step(head, d);
    if (n && !seen.has(n + '')) { seen.add(n + ''); q.push([n, k]); }
  }
  const first = q.length ? q[0][1] : null;
  while (q.length) {
    const [c, k] = q.shift();
    const b = chase && s.bonus;
    if (b ? c[1] === b.y && (c[0] === b.x || c[0] === b.x + 1)
          : s.food && c[0] === s.food[0] && c[1] === s.food[1]) return k;
    for (const kk in D) {
      const n = step(c, D[kk]);
      if (n && !seen.has(n + '')) { seen.add(n + ''); q.push([n, k]); }
    }
  }
  return first;
}"""

DIR_KEYS = {"ArrowUp": [0, -1], "ArrowDown": [0, 1], "ArrowLeft": [-1, 0], "ArrowRight": [1, 0]}
failures = []


def check(cond, msg):
    print(("  ok    " if cond else "  FAIL  ") + msg)
    if not cond:
        failures.append(msg)


def serve():
    handler = functools.partial(QuietHandler, directory=ROOT)
    httpd = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd, "http://127.0.0.1:%d/" % httpd.server_address[1]


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def watch(page):
    errors = []
    page.on("console", lambda m: errors.append(m.type + ": " + m.text) if m.type in ("error", "warning") else None)
    page.on("pageerror", lambda e: errors.append("pageerror: " + str(e)))
    page.on("requestfailed", lambda r: errors.append("requestfailed: " + r.url))
    return errors


def fits(page):
    return page.evaluate("""() => {
      const r = document.querySelector('.phone').getBoundingClientRect(), e = document.documentElement;
      return e.scrollHeight <= innerHeight && e.scrollWidth <= innerWidth &&
             r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight && r.right <= innerWidth;
    }""")


def autoplay_keys(page, ms):
    """play for `ms` real milliseconds with real key presses chosen by the autopilot"""
    for _ in range(ms // 40):
        key = page.evaluate(AUTOPILOT, False)
        if key is None:
            break
        s = page.evaluate("yilan.state()")
        cur = s["queue"][-1] if s["queue"] else s["dir"]
        if DIR_KEYS[key] != cur:
            page.keyboard.press(key)
        page.wait_for_timeout(40)


def run_checks(browser, base):
    os.makedirs(SHOTS, exist_ok=True)

    print("desktop 1280x800")
    ctx = browser.new_context(viewport={"width": 1280, "height": 800})
    page = ctx.new_page()
    errors = watch(page)
    page.goto(base + "index.html?seed=3")
    page.wait_for_timeout(500)
    check(page.evaluate("yilan.state().mode") == "menu", "starts on the menu")
    check(page.evaluate("document.documentElement.lang") == "tr", "Turkish by default")
    check(fits(page), "phone fits the viewport, no scrolling")
    page.screenshot(path=os.path.join(SHOTS, "desktop-menu.png"))
    page.keyboard.press("Space")
    page.wait_for_timeout(100)
    check(page.evaluate("yilan.state().mode") == "play", "Space starts a game")
    autoplay_keys(page, 6000)
    page.screenshot(path=os.path.join(SHOTS, "desktop-play.png"))
    page.keyboard.press("p")
    s = page.evaluate("yilan.state()")
    check(s["score"] > 0, "arrow keys play: score %d, length %d" % (s["score"], len(s["snake"])))
    check(s["mode"] == "pause", "P pauses")
    page.wait_for_timeout(200)
    page.screenshot(path=os.path.join(SHOTS, "desktop-pause.png"))
    page.keyboard.press("Escape")
    check(page.evaluate("yilan.state().mode") == "menu", "Escape in pause goes to the menu")
    page.keyboard.press("*")
    check(page.evaluate("yilan.state().walls") is True, "* turns walls on")
    page.keyboard.press("Enter")
    page.wait_for_timeout(6000)  # no turns: the snake hits the right wall
    check(page.evaluate("yilan.state().mode") == "over", "with walls the snake dies at the edge")
    page.screenshot(path=os.path.join(SHOTS, "desktop-over.png"))
    best = page.evaluate("localStorage.getItem('yilan.best.open')")
    check(best is not None and int(best) == s["score"], "high score saved in localStorage (%s)" % best)
    page.keyboard.press("Digit5")
    check(page.evaluate("yilan.state().mode") == "play", "5 restarts after game over")
    page.keyboard.press("Escape")
    page.keyboard.press("Escape")
    page.keyboard.press("*")
    page.click("#btn-lang")
    check(page.evaluate("document.documentElement.lang") == "en", "EN toggle switches the language")
    check(page.get_attribute(".keypad [data-act=up]", "aria-label") == "Up (2)", "button labels follow the language")
    page.keyboard.press("Space")
    check(page.evaluate("yilan.state().mode") == "play", "Space still starts a game after clicking a toolbar button")
    page.keyboard.press("Escape")
    page.keyboard.press("Escape")
    page.keyboard.press("m")
    check(page.get_attribute("#btn-sound", "aria-pressed") == "false", "M mutes, the sound button shows it")
    page.wait_for_timeout(300)
    page.screenshot(path=os.path.join(SHOTS, "desktop-menu-en.png"))
    check(not errors, "no console errors (%s)" % "; ".join(errors))
    ctx.close()

    print("mobile 390x844, touch")
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=3,
                              is_mobile=True, has_touch=True)
    page = ctx.new_page()
    errors = watch(page)
    page.goto(base + "index.html?seed=5")
    page.wait_for_timeout(500)
    check(fits(page), "phone fits 390x844 without scrolling")
    page.screenshot(path=os.path.join(SHOTS, "mobile-menu.png"))
    page.tap(".keypad [data-act=ok]")
    check(page.evaluate("yilan.state().mode") == "play", "tapping 5 starts a game")
    page.wait_for_timeout(300)
    cdp = ctx.new_cdp_session(page)

    def swipe(dx, dy):
        x, y = 195, 260
        cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": x, "y": y}]})
        for i in range(1, 7):
            cdp.send("Input.dispatchTouchEvent", {"type": "touchMove",
                                                  "touchPoints": [{"x": x + dx * i / 6, "y": y + dy * i / 6}]})
        cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})

    swipe(0, -70)
    page.wait_for_timeout(400)
    check(page.evaluate("yilan.state().dir") == [0, -1], "swipe up turns the snake up")
    swipe(-70, 0)
    page.wait_for_timeout(400)
    check(page.evaluate("yilan.state().dir") == [-1, 0], "swipe left turns it left")
    page.tap(".keypad [data-act=down]")
    page.wait_for_timeout(400)
    check(page.evaluate("yilan.state().dir") == [0, 1], "tapping 8 turns it down")
    page.screenshot(path=os.path.join(SHOTS, "mobile-play.png"))
    check(not errors, "no console errors (%s)" % "; ".join(errors))
    ctx.close()

    print("opened straight from disk (file://)")
    ctx = browser.new_context(viewport={"width": 1280, "height": 800})
    page = ctx.new_page()
    errors = watch(page)
    page.goto("file://" + os.path.join(ROOT, "index.html"))
    page.wait_for_timeout(300)
    page.keyboard.press("Space")
    page.wait_for_timeout(400)
    check(page.evaluate("yilan.state().mode") == "play", "index.html works without a server")
    check(not errors, "no console errors (%s)" % "; ".join(errors))
    ctx.close()

    print("localStorage blocked, reduced motion")
    ctx = browser.new_context(viewport={"width": 390, "height": 664}, reduced_motion="reduce")
    ctx.add_init_script("""Object.defineProperty(window, 'localStorage',
        {get() { throw new DOMException('blocked', 'SecurityError'); }});""")
    page = ctx.new_page()
    errors = watch(page)
    page.goto(base + "index.html")
    page.wait_for_timeout(300)
    page.keyboard.press("Enter")
    page.wait_for_timeout(500)
    check(page.evaluate("yilan.state().mode") == "play", "works without localStorage")
    check(fits(page), "fits a short 390x664 viewport")
    check(not errors, "no console errors (%s)" % "; ".join(errors))
    page.screenshot(path=os.path.join(SHOTS, "short-reduced-motion.png"))
    ctx.close()


def phone_shot(page, path):
    """the phone with its shadow on a transparent background"""
    tag = page.add_style_tag(content="html, body { background: transparent !important; } .bar, .hint { visibility: hidden; }")
    r = page.locator(".phone").bounding_box()
    clip = {"x": r["x"] - 30, "y": r["y"] - 20, "width": r["width"] + 60, "height": r["height"] + 70}
    page.screenshot(path=path, clip=clip, omit_background=True)
    tag.evaluate("e => e.remove()")


def build_preview(browser, base):
    from PIL import Image, ImageOps

    docs = os.path.join(ROOT, "docs")
    tmp = tempfile.mkdtemp(prefix="yilan-")
    ctx = browser.new_context(viewport={"width": 700, "height": 1000}, device_scale_factor=1)
    page = ctx.new_page()
    page.goto(base + "index.html?seed=15")  # a seed where the first bonus shows up early
    page.wait_for_timeout(400)
    page.evaluate("localStorage.clear(); localStorage.setItem('yilan.best.open', '120')")
    page.reload()
    page.wait_for_timeout(400)
    page.evaluate("yilan.manual(true)")

    # --- gif: menu, then the autopilot plays, then a deliberate crash ---
    frames, fps, n = [], 20, 0

    def grab(count):
        nonlocal n
        for _ in range(count):
            page.evaluate("yilan.advance(%d)" % (1000 // fps))
            path = os.path.join(tmp, "f%04d.png" % n)
            page.locator(".bezel").screenshot(path=path)
            frames.append(path)
            n += 1

    def steer_until(cond_js, max_frames, chase=False):
        for _ in range(max_frames):
            key = page.evaluate(AUTOPILOT, chase)
            if key:
                page.evaluate("k => yilan.press(k)", {"ArrowUp": "up", "ArrowDown": "down",
                                                       "ArrowLeft": "left", "ArrowRight": "right"}[key])
            grab(1)
            if page.evaluate(cond_js):
                return

    grab(30)
    page.evaluate("yilan.press('ok')")
    steer_until("!!yilan.state().bonus", 400)
    steer_until("!yilan.state().bonus", 120, chase=True)
    steer_until("false", 12)
    # curl into its own body: three clockwise turns in a row
    cw = {(1, 0): "down", (0, 1): "left", (-1, 0): "up", (0, -1): "right"}
    for _ in range(4):
        s = page.evaluate("yilan.state()")
        if s["mode"] != "play":
            break
        page.evaluate("k => yilan.press(k)", cw[tuple(s["dir"])])
        for _ in range(8):
            grab(1)
            if page.evaluate("yilan.state().mode !== 'play' || yilan.state().queue.length === 0"):
                break
    grab(60)
    if shutil.which("ffmpeg"):
        gif = os.path.join(docs, "preview.gif")
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-framerate", str(fps), "-i",
                        os.path.join(tmp, "f%04d.png"), "-vf",
                        "split[a][b];[a]palettegen=max_colors=48:stats_mode=full[p];"
                        "[b][p]paletteuse=dither=none:diff_mode=rectangle",
                        "-loop", "0", gif], check=True)
        print("  gif   %s (%d frames, %d KB)" % (gif, len(frames), os.path.getsize(gif) // 1024))

    # --- png: two real screenshots side by side, the menu and a game in progress ---
    ctx.close()
    # sized so the phone is captured at its final size: no resampling, crisp dots
    ctx = browser.new_context(viewport={"width": 700, "height": 744}, device_scale_factor=1)
    page = ctx.new_page()
    page.goto(base + "index.html?seed=11")
    page.evaluate("localStorage.setItem('yilan.best.open', '120')")
    page.reload()
    page.wait_for_timeout(300)
    page.evaluate("yilan.manual(true); yilan.advance(1200); yilan.settle()")
    a = os.path.join(tmp, "a.png")
    phone_shot(page, a)
    page.evaluate("yilan.press('ok')")
    steer_until("yilan.state().eaten >= 5 && !!yilan.state().bonus && yilan.state().bonus.left < 21", 600)
    page.evaluate("yilan.settle()")
    b = os.path.join(tmp, "b.png")
    phone_shot(page, b)
    ctx.close()

    pa, pb = Image.open(a).convert("RGBA"), Image.open(b).convert("RGBA")
    W, H = 960, pa.height + 16
    bg = Image.new("RGB", (W, H), (13, 17, 15))
    glow = ImageOps.invert(Image.radial_gradient("L")).resize((W, H), Image.BICUBIC).point(lambda v: int(v * 0.6))
    bg.paste(Image.new("RGB", (W, H), (38, 50, 35)), (0, 0), glow)
    gap = (W - pa.width - pb.width) // 3
    for img, x in ((pa, gap), (pb, gap * 2 + pa.width)):
        bg.paste(img, (x, 12), img)
    out = os.path.join(docs, "preview.png")
    bg.save(out, optimize=True)
    if os.path.getsize(out) > 400 * 1024:  # keep it light: fall back to a dithered palette
        bg.quantize(colors=256, dither=Image.Dither.FLOYDSTEINBERG).save(out, optimize=True)
    print("  png   %s (%d KB)" % (out, os.path.getsize(out) // 1024))
    shutil.rmtree(tmp, ignore_errors=True)


def main():
    httpd, base = serve()
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=CHROME, args=[
            "--disable-gpu", "--disable-background-networking", "--disable-sync",
            "--no-first-run", "--disable-component-update"])
        run_checks(browser, base)
        if "--preview" in sys.argv:
            print("preview images")
            build_preview(browser, base)
        browser.close()
    httpd.shutdown()
    print("\n%s (screenshots in %s)" % ("FAILED: %d" % len(failures) if failures else "all checks passed", SHOTS))
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
