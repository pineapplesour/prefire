"""Record the Prefire demo video by driving the live site, with narration timed to each scene.

usage: ~/miniconda3/bin/python video/record.py BASE_URL OUT_DIR
  1. edge-tts narrates each scene of video/scenes.json (text = texts/SCRIPT.md narration)
  2. Playwright drives the site; CDP screencast frames are kept with wall-clock timestamps
  3. ffmpeg builds a constant 30 fps video and lays the narration under it -> OUT_DIR/demo.mp4 (+ demo.srt)
Captions are drawn on the page (bottom bar), so the video and the .srt say the same thing.
Adapted from the recorder of an earlier project of mine.
"""
import sys, os, json, time, subprocess, re, base64
from playwright.sync_api import sync_playwright

BASE, OUT = sys.argv[1].rstrip("/") + "/", os.path.abspath(sys.argv[2])
HERE = os.path.dirname(os.path.abspath(__file__))
os.makedirs(OUT, exist_ok=True)
W, H = 1440, 900
EDGE = os.path.expanduser("~/miniconda3/bin/edge-tts")
VOICE = "en-US-AndrewNeural"
CHROME = os.path.expanduser("~/.cache/ms-playwright/chromium-1200/chrome-linux64/chrome")
REPO = "https://github.com/pineapplesour/prefire/blob/main/"
scenes = json.load(open(os.path.join(HERE, "scenes.json")))
for s in scenes:
    mp3 = os.path.join(OUT, f"tts_{s['id']}.mp3")
    if not os.path.exists(mp3) or os.path.getsize(mp3) == 0:
        subprocess.run([EDGE, "--voice", VOICE, "--rate=+4%", "--text", s["say"], "--write-media", mp3], check=True, capture_output=True)
    s["dur"] = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", mp3], capture_output=True, text=True).stdout.strip())
    print(s["id"], round(s["dur"], 1), flush=True)
print("narration total", round(sum(s["dur"] + 0.6 for s in scenes), 1), flush=True)

OVERLAY = """
(() => { if (document.getElementById('demo-cap')) return;
  const st = document.createElement('style');
  st.textContent = `#demo-cap{position:fixed;left:50%;bottom:22px;transform:translateX(-50%);max-width:1120px;width:max-content;background:rgba(25,31,40,.9);color:#fff;font:600 22px/1.4 -apple-system,Segoe UI,sans-serif;padding:12px 24px;border-radius:14px;z-index:2147483646;text-align:center;pointer-events:none}
  #demo-cap:empty{display:none} #demo-cur{position:fixed;left:720px;top:450px;width:24px;height:24px;margin:-12px 0 0 -12px;border-radius:50%;background:rgba(0,132,222,.3);border:2px solid #0084de;z-index:2147483647;pointer-events:none;transition:left .55s ease,top .55s ease}`;
  document.documentElement.appendChild(st);
  const c = document.createElement('div'); c.id = 'demo-cap'; document.documentElement.appendChild(c);
  const k = document.createElement('div'); k.id = 'demo-cur'; document.documentElement.appendChild(k);
})()"""
srt, PUMP, CUR = [], [None], [""]
t0 = None


def now(): return time.time() - t0
def nap(sec=0.05):
    PUMP[0].wait_for_timeout(int(sec * 1000)) if PUMP[0] else time.sleep(sec)


def cap(pg, text=None):
    if text is not None: CUR[0] = text
    try:
        pg.evaluate(OVERLAY); pg.evaluate("t => { document.getElementById('demo-cap').textContent = t }", CUR[0])
    except Exception: pass


def chunks(text):
    parts = re.split(r"(?<=[.!?:])\s+", text); out, cur = [], ""
    for p in parts:
        if len(cur) + len(p) > 110 and cur: out.append(cur); cur = p
        else: cur = (cur + " " + p).strip()
    out += [cur] if cur else []
    res = []  # split any chunk still too long at a comma
    for c in out:
        while len(c) > 130 and ", " in c[40:]:
            k = c.index(", ", max(40, len(c) // 2 - 30)) + 1; res.append(c[:k]); c = c[k:].strip()
        res.append(c)
    return res


def scene(pg, sid, actions):
    s = next(x for x in scenes if x["id"] == sid); start = now(); s["start"] = start
    parts = chunks(s["say"]); total = sum(len(p) for p in parts); marks, acc = [], 0
    for p in parts: marks.append((start + s["dur"] * acc / total, p)); acc += len(p)
    st = {"i": 0}
    def tick():
        while st["i"] < len(marks) and now() >= marks[st["i"]][0]:
            cap(pg, marks[st["i"]][1]); st["i"] += 1
    tick(); actions(tick)
    while now() < start + s["dur"] + 0.6: tick(); nap()
    for k, (t, p) in enumerate(marks):
        srt.append((t, marks[k + 1][0] if k + 1 < len(marks) else start + s["dur"] + 0.3, p))


def wait(sec, tick):
    t = time.time()
    while time.time() - t < sec: tick(); nap(0.05)


def move(pg, sel, tick, dx=None, dy=None):
    loc = pg.locator(sel).first
    loc.scroll_into_view_if_needed(); box = loc.bounding_box()
    x = box["x"] + (box["width"] / 2 if dx is None else dx); y = box["y"] + (box["height"] / 2 if dy is None else dy)
    pg.evaluate(OVERLAY)
    pg.evaluate("([x,y]) => { const c = document.getElementById('demo-cur'); c.style.left = x + 'px'; c.style.top = y + 'px'; }", [x, y])
    wait(0.65, tick); return x, y


def click(pg, sel, tick, pause=0.5):
    move(pg, sel, tick); pg.locator(sel).first.click(); cap(pg); wait(pause, tick)


def scroll_el(pg, sel, tick, sec=0.9, block="center"):
    pg.locator(sel).first.evaluate(f"e => e.scrollIntoView({{behavior: 'smooth', block: '{block}'}})"); wait(sec, tick)


def scroll_to(pg, y, tick, sec=0.8):
    pg.evaluate("y => window.scrollTo({top: y, behavior: 'smooth'})", y); wait(sec, tick)


def goto(pg, url, tick, settle=1.2):
    pg.goto(url)
    if url.startswith(BASE): pg.reload()  # the app reads the hash on load only
    pg.wait_for_load_state("networkidle")
    if url.startswith(BASE): pg.wait_for_selector(".headline", timeout=60000)
    cap(pg); wait(settle, tick)


CARD = """<html><body style="margin:0;height:100vh;display:flex;align-items:center;justify-content:center;background:#fff;font-family:-apple-system,Segoe UI,sans-serif;color:#191f28">
<div style="max-width:1080px;padding:40px">%s</div></body></html>"""
TITLE = CARD % """<div style="font-size:28px;font-weight:700;color:#0084de;margin-bottom:24px">Prefire</div>
<div style="font-size:64px;font-weight:800;line-height:1.15;letter-spacing:-.03em">VALORANT scouting for Cloud9.<br><span style="color:#0084de">Utility spots and Operator timings.</span></div>
<div style="font-size:24px;color:#6b7684;margin-top:28px">From GRID match data: 1,971 maps, 40,380 rounds. Every number with the rounds behind it.</div>"""
CLOSE = CARD % """<div style="font-size:28px;font-weight:700;color:#0084de;margin-bottom:24px">Prefire</div>
<div style="font-size:58px;font-weight:800;line-height:1.2;letter-spacing:-.03em">Scout the setup<br>before you walk into it.</div>
<div style="font-size:24px;color:#6b7684;margin-top:28px">prefire-c9.pages.dev · github.com/pineapplesour/prefire<br>Built with Junie (JetBrains). Data: GRID, aggregate counts only.</div>"""
PHONE = """<html><body style="margin:0;height:100vh;display:flex;align-items:center;justify-content:center;gap:60px;background:#f2f4f6;font-family:-apple-system,Segoe UI,sans-serif;color:#191f28">
<iframe id="ph" src="%s" style="width:390px;height:780px;border:10px solid #191f28;border-radius:36px;background:#fff"></iframe>
<div style="font-size:44px;font-weight:800;letter-spacing:-.02em;line-height:1.25">390 px phone.<br><span style="color:#0084de">Same data, no login.</span></div></body></html>"""

SENT = BASE + "#team=1079&map=lotus&side=defense&lens=utility&period=recent"
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME)
    ctx = b.new_context(viewport={"width": W, "height": H})
    pg = ctx.new_page(); PUMP[0] = pg
    pg.goto(BASE + "#team=96&map=lotus&side=defense&lens=operator&period=all"); pg.wait_for_load_state("networkidle")  # warm the cache
    pg.goto(BASE + "#team=79&map=lotus&side=defense&lens=utility&period=recent"); pg.wait_for_load_state("networkidle")
    fdir = os.path.join(OUT, "frames"); os.makedirs(fdir, exist_ok=True)
    for f in os.listdir(fdir): os.remove(os.path.join(fdir, f))
    frames = []; cdp = ctx.new_cdp_session(pg)
    def on_frame(ev):
        fn = os.path.join(fdir, f"{len(frames):05d}.jpg")
        open(fn, "wb").write(base64.b64decode(ev["data"])); frames.append((ev["metadata"]["timestamp"], fn))
        try: cdp.send("Page.screencastFrameAck", {"sessionId": ev["sessionId"]})
        except Exception: pass
    cdp.on("Page.screencastFrame", on_frame)
    pg.set_content(TITLE)
    cdp.send("Page.startScreencast", {"format": "jpeg", "quality": 92, "maxWidth": W, "maxHeight": H, "everyNthFrame": 1})
    t0 = time.time()

    def title(tick):
        wait(max(0.5, scenes[0]["dur"] - 4.5), tick)
        goto(pg, SENT, tick)
    scene(pg, "title", title)

    def utility(tick):
        move(pg, ".headline h1", tick); wait(3.0, tick)
        move(pg, ".headline .hl-num >> nth=0", tick); wait(2.5, tick)
        move(pg, ".headline .hl-num >> nth=1", tick); wait(3.0, tick)
        move(pg, ".map-svg .pin >> nth=0", tick); wait(2.0, tick)
        move(pg, ".map-svg .aim >> nth=0", tick); wait(2.0, tick)
        move(pg, ".timing", tick, dx=40)
    scene(pg, "utility", utility)

    def findings(tick):
        for i in (2, 3, 4):
            click(pg, f".findings li:nth-of-type({i}) button", tick, pause=1.0)
        click(pg, ".chips[aria-label='Utility type'] button:has-text('Recon')", tick, pause=1.0)
        click(pg, ".chips[aria-label='Utility type'] button:has-text('Smokes')", tick, pause=1.0)
        click(pg, ".chips[aria-label='Utility type'] button:has-text('Placeable')", tick, pause=0.8)
        move(pg, "button.link:has-text('Casts from spawn')", tick)
    scene(pg, "findings", findings)

    def answer(tick):
        scroll_el(pg, ".counter", tick, block="center")
        move(pg, ".counter-title", tick); wait(4.0, tick)
        move(pg, ".counter li >> nth=0", tick)
    scene(pg, "answer", answer)

    def operator(tick):
        scroll_to(pg, 0, tick, 0.6)
        click(pg, ".team-btn", tick, pause=0.4)
        pg.locator(".search").first.type("G2", delay=120); wait(0.6, tick)
        click(pg, ".rows .row:has-text('G2 Esports')", tick, pause=1.2)
        click(pg, ".seg[aria-label='Period'] button:has-text('All data')", tick, pause=0.8)
        if pg.locator(".maps button.on:has-text('Lotus')").count() == 0:
            click(pg, ".maps button:has-text('Lotus')", tick, pause=0.8)
        click(pg, ".seg[aria-label='Side'] button:has-text('Defense')", tick, pause=0.5)
        click(pg, ".tabs button:has-text('Operator')", tick, pause=1.2)
        move(pg, ".headline h1", tick); wait(3.0, tick)
        move(pg, ".map-svg .pin-on", tick); wait(4.0, tick)
        for i in range(3):
            move(pg, f".phases .phase >> nth={i}", tick); wait(1.5, tick)
        move(pg, ".kvbox", tick)
    scene(pg, "operator", operator)

    def clock(tick):
        click(pg, ".tabs button:has-text('Positions')", tick, pause=0.6)
        click(pg, ".clock .play", tick, pause=0.3)
    scene(pg, "clock", clock)

    def evidence(tick):
        scroll_el(pg, ".evidence", tick, block="center")
        click(pg, ".evidence button.link", tick, pause=1.5)
        scroll_to(pg, 0, tick, 0.6)
        click(pg, ".team-btn", tick, pause=0.6)
        click(pg, ".rows .row:has-text('Cloud9') >> nth=0", tick, pause=1.0)
        click(pg, ".tabs button:has-text('Utility')", tick, pause=0.8)
    scene(pg, "evidence", evidence)

    def mobile(tick):
        pg.set_content(PHONE % SENT); wait(1.2, tick); cap(pg)
        wait(1.5, tick)
        pg.evaluate("document.getElementById('ph').contentWindow.scrollTo({top: 420, behavior: 'smooth'})")
    scene(pg, "mobile", mobile)

    def junie(tick):
        goto(pg, REPO + "docs/AI_WORKFLOW.md", tick, 1.5)
        try: scroll_el(pg, "h2:has-text('The split'), .markdown-heading:has-text('The split')", tick, 1.2, "start")
        except Exception: scroll_to(pg, 500, tick)
        wait(5.0, tick)
        try: scroll_el(pg, "p:has-text('Task 06 - pipeline tests')", tick, 1.2, "center")
        except Exception: scroll_to(pg, 2400, tick)
        wait(4.0, tick)
        goto(pg, REPO + "docs/ai-workflow/junie-task-06.txt", tick, 1.0)
        pg.keyboard.press("End"); wait(1.5, tick)
    scene(pg, "junie", junie)

    scene(pg, "close", lambda tick: pg.set_content(CLOSE))
    wait(1.0, lambda: None)
    t_end = time.time()
    cdp.send("Page.stopScreencast"); ctx.close(); b.close()

keep = sorted(frames)
seq = os.path.join(OUT, "seq"); os.makedirs(seq, exist_ok=True)
for f in os.listdir(seq): os.remove(os.path.join(seq, f))
j, nout = 0, int((t_end - t0) * 30)
for k in range(nout):
    t = t0 + k / 30
    while j + 1 < len(keep) and keep[j + 1][0] <= t: j += 1
    os.symlink(keep[j][1], os.path.join(seq, f"{k:06d}.jpg"))
vid = os.path.join(OUT, "screen.mp4")
subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-threads", "4", "-framerate", "30", "-i", os.path.join(seq, "%06d.jpg"), "-vf", f"scale={W}:{H}",
                "-c:v", "libx264", "-preset", "veryfast", "-crf", "16", "-pix_fmt", "yuv420p", vid], check=True)


def ts(t):
    t = max(t, 0); h = int(t // 3600); m = int(t % 3600 // 60); s = t % 60
    return f"{h:02d}:{m:02d}:{s:06.3f}".replace(".", ",")


with open(os.path.join(OUT, "demo.srt"), "w") as f:
    for i, (a, bb, txt) in enumerate(srt, 1): f.write(f"{i}\n{ts(a)} --> {ts(bb)}\n{txt}\n\n")
inputs, fl = ["-i", vid], []
for k, s in enumerate(scenes):
    inputs += ["-i", os.path.join(OUT, f"tts_{s['id']}.mp3")]; fl.append(f"[{k + 1}:a]adelay={int(s['start'] * 1000)}:all=1[a{k}]")
mix = "".join(f"[a{k}]" for k in range(len(scenes))) + f"amix=inputs={len(scenes)}:normalize=0,loudnorm=I=-16:TP=-1.5[a]"
subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-threads", "4", *inputs, "-filter_complex", ";".join(fl) + ";" + mix, "-map", "0:v", "-map", "[a]",
                "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-pix_fmt", "yuv420p", "-r", "30", "-c:a", "aac", "-b:a", "160k",
                os.path.join(OUT, "demo.mp4")], check=True)
json.dump([{k: s[k] for k in ("id", "say", "start", "dur")} for s in scenes], open(os.path.join(OUT, "timeline.json"), "w"), indent=1)
print("done", os.path.join(OUT, "demo.mp4"), round(t_end - t0, 1), "s")
