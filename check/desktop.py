"""Windows-only. Run after desktop/build.py in a private profile with loopback debugging."""

import ctypes as ct
import json
import os
import socket
import sqlite3
import subprocess
import sys
import tempfile
import time
import urllib.request
from contextlib import contextmanager
from pathlib import Path

from playwright.sync_api import sync_playwright

here = Path(__file__).resolve().parent
out = here / "out"
out.mkdir(exist_ok=True)
folder = Path(tempfile.mkdtemp(prefix="desktop-", dir=out))
app = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else here.parent / "dist" / "AI-Tank-Arena.exe"
errors = []
u = ct.windll.user32


def windows(p):
    found = []

    def cb(w, r):
        n = ct.c_ulong()
        u.GetWindowThreadProcessId(w, ct.byref(n))
        if n.value == p.pid:
            txt = ct.create_unicode_buffer(512)
            u.GetWindowTextW(w, txt, 512)
            if txt.value and not txt.value.startswith(("Default IME", "MSCTFIME UI")):
                found.append((w, txt.value))
        return 1

    f = ct.WINFUNCTYPE(ct.c_bool, ct.c_void_p, ct.c_void_p)(cb)
    u.EnumWindows(f, 0)
    return found


def start(pw, exe=app):
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        port = s.getsockname()[1]
    env = {
        **os.environ,
        "LOCALAPPDATA": str(folder),
        "WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS": f"--remote-debugging-address=127.0.0.1 --remote-debugging-port={port} --disable-background-timer-throttling --disable-renderer-backgrounding --disable-backgrounding-occluded-windows",
    }
    for name in list(env):
        if name.upper().endswith(("TOKEN", "SECRET", "KEY")):
            env.pop(name)
    env["NO_PROXY"] = "localhost,127.0.0.1"
    si = subprocess.STARTUPINFO()
    si.dwFlags |= subprocess.STARTF_USESHOWWINDOW
    si.wShowWindow = subprocess.SW_HIDE
    p = subprocess.Popen([str(exe)], env=env, startupinfo=si)
    openurl = urllib.request.build_opener(urllib.request.ProxyHandler({})).open
    url = "http://127.0.0.1:" + str(port)
    try:
        for k in range(180):
            if p.poll() is not None:
                raise RuntimeError("Exited " + str(p.returncode))
            try:
                tabs = json.load(openurl(url + "/json/list", timeout=0.4))
                if any(t["url"].startswith("https://arena.invalid") for t in tabs):
                    break
            except OSError:
                pass
            time.sleep(0.12)
        else:
            print("Windows", windows(p))
            raise RuntimeError("No WebView2")
        os.environ["NO_PROXY"] = "localhost,127.0.0.1"
        b = pw.chromium.connect_over_cdp(url, timeout=8000)
        page = next(pg for pg in b.contexts[0].pages if pg.url.startswith("https://arena.invalid/"))
        page.on("pageerror", lambda err: errors.append(str(err)))
        page.on("console", lambda m: print("ERR", m.text) if m.type == "error" else None)
        page.set_default_timeout(8000)
        page.wait_for_selector("#primaryAction:enabled")
        assert page.evaluate("desktop")
        return p, b, page
    except BaseException:
        if p.poll() is None:
            p.terminate()
            p.wait(10)
        raise


def wait(page, test, arg=None, timeout=12):
    end = time.monotonic() + timeout
    while time.monotonic() < end:
        if page.evaluate(test, arg):
            return
        page.wait_for_timeout(45)
    raise RuntimeError(
        "Timeout: "
        + test
        + " "
        + str(page.evaluate("()=>[phase,$('feedback').innerText,$('live').innerText]"))
    )


def close(p):
    if p.poll() is not None:
        return
    try:
        win = next(w for w, t in windows(p) if t == "AI 坦克乱斗")
        u.PostMessageW(win, 0x10, 0, 0)
        p.wait(14)
        assert p.returncode == 0
    except BaseException:
        print("close error", windows(p))
        if p.poll() is None:
            p.terminate()
            p.wait(10)
        raise


def states():
    db = folder / "AI-Tank-Arena/saves/arena.sqlite3"
    with sqlite3.connect(db) as c:
        assert c.execute("pragma integrity_check").fetchone() == ("ok",)
        return [
            json.loads(t[0])
            for t in c.execute("select payload from archive where k like '%/head' order by k")
        ]


@contextmanager
def run_app(pw):
    p, b, page = start(pw)
    try:
        yield page
    finally:
        close(p)
    assert not errors, errors


def new(page, i):
    page.click(f'[data-new="{i}"]')
    page.fill("#saveName", "联赛 " + str(i))
    page.click("#modActions .primary")
    wait(page, "()=>current&&!busyIO&&!restoring&&phase==='lobby'")


def back(page):
    page.click("#homeBtn")
    wait(page, "()=>!current&&phase==='hall'&&!busyIO")


def enter(page, i):
    page.click(f'[data-slot="{i}"]')
    wait(page, "()=>current&&!busyIO&&!restoring")


def duel(page):
    page.fill("#count", "2")
    page.press("#count", "Enter")
    page.locator("label[for=items]").click()
    page.fill("#rounds", "7")


def code(page, n, src):
    page.click(f'[data-index="{n}"]')
    page.fill("#code", src)
    page.click("#check")
    wait(page, "()=>team[selected].state==='ok'||team[selected].state==='bad'")
    assert page.evaluate("team[selected].state==='ok'"), page.locator("#feedback").inner_text()


def play(page):
    page.click("#play")
    wait(page, "()=>phase==='game'||phase==='failed'||team.some(t=>t.state==='bad')")
    assert page.evaluate("phase") == "game", page.locator("#feedback").inner_text()
    page.click('[data-v="3"]')


def verify_season(pw):
    src = "// BOT: TestOne\nfunction decide(s){return {move:{x:.45,y:.2},aim:s.enemies[0],fire:true}}"
    draft = src.replace("x:.45", "x:-.27") + "\n// V2 断点"
    with run_app(pw) as page:
        new(page, 1)
        duel(page)
        page.fill("#seconds", "2")
        page.click("#chooseMap")
        page.click("#fixedMode")
        if not page.evaluate("choice.deck.includes('courtyard')"):
            page.click('[data-key="courtyard"]')
        page.click('[data-key="circuit"]')
        page.click('[data-skin="moss"]')
        page.click("#useMap")
        code(page, 0, src)
        play(page)
        for i in range(3):
            if i:
                page.click("#advance")
            wait(
                page,
                "n=>history.length===n&&phase==='review'&&$('advance')&&!$('advance').disabled",
                i + 1,
            )
        stats = page.evaluate("JSON.stringify(history)")
        assert page.evaluate("g.venue==='courtyard'&&g.skin==='moss'")
        page.click("#editRound")
        page.fill("#code", draft)
    h = states()[0]
    assert len(h["history"]) == 3 and h["stage"] == "edit"
    assert h["config"]["team"][0]["code"] == draft and h["original"][0]["code"] == src
    print("3 rounds + immediate close on new draft + committed database PASS")
    with run_app(pw) as page:
        enter(page, 1)
        assert page.input_value("#code") == draft
        assert page.evaluate("JSON.stringify(history)") == stats
        assert page.locator("#play").inner_text() == "继续第 4 局"
        page.click("#cancelEdit")
        page.click("#editRound")
        assert page.input_value("#code") == src
        code(page, 0, draft)
        play(page)
        wait(page, "()=>history.length===4&&phase==='review'&&!current.error&&!$('advance').disabled")
        assert page.evaluate("JSON.stringify(history.slice(0,3))") == stats
        assert page.evaluate(
            """async()=> (await readRecord(3)).entries[0].version!==latestRecord.entries[0].version"""
        )
        page.click("#scoreFile")
        page.select_option("#reportRound", "0")
        wait(page, "()=>$('allText').value.includes('TestOne')")
        page.click("#modActions button:nth-child(2)")
        page.wait_for_selector("#scrub")
        assert "第 1 局" in page.locator("#modTitle").inner_text()
        page.click("#close")
        back(page)
        for i in range(2, 11):
            new(page, i)
            page.fill("#rounds", str(i * 10))
            page.fill("#name", "模型 " + str(i))
            back(page)
        assert page.locator("#importSave").is_disabled()
    assert len(states()) == 10
    with run_app(pw) as page:
        assert page.evaluate(
            "library.slice(1).every((h,i)=>h.title==='联赛 '+(i+2)&&h.config.team[0].name==='模型 '+(i+2)&&h.config.rounds===(i+2)*10)"
        )
        enter(page, 1)
        assert page.evaluate(
            "history.length===4&&g.venue==='circuit'&&g.skin==='moss'&&history[2].frames===120&&history[3].frames===120"
        )
        assert page.evaluate("team[0].code") == draft
    print("Reopen, cancel & update strategy, scores, old replay, 10 independent slots PASS")


def verify_no_timer(pw):
    src = """// BOT: Memory
function decide(s) {
  const n=s.memory.n=(s.memory.n||0)+1;
  if (s.frame>250 && n!==s.frame+1) throw Error('Memory mismatch '+s.frame+' '+n);
  if (!s.rules.unlimited || s.rules.limit!==Infinity) throw Error('Clock');
  return {move:{x:0,y:0},aim:{x:s.me.x+s.random(),y:s.me.y+1},fire:false};
}"""
    with run_app(pw) as page:
        enter(page, 2)
        duel(page)
        page.check("#unlimited")
        code(page, 0, src)
        code(page, 1, src.replace("Memory", "Timer"))
        play(page)
        wait(page, "()=>g.frame>3680||phase!=='game'", timeout=140)
        assert page.evaluate("phase==='game'&&!g.done&&g.time>60&&g.limit===0")
        page.click("#pause")
        wait(page, "()=>!processing&&current.frames===g.frame")
        frame = page.evaluate("g.frame")
        state = page.evaluate("JSON.stringify(g.tape.slice(-10))")
    head = next(h for h in states() if h["slot"] == 2)
    assert head["live"] == frame
    with run_app(pw) as page:
        enter(page, 2)
        assert page.evaluate("paused&&resumeNeeded&&g.frame") == frame
        assert page.evaluate("JSON.stringify(g.tape.slice(-10))") == state
        page.click("#pause")
        wait(page, "n=>g.frame>n+45||phase==='failed'", frame, timeout=45)
        assert page.evaluate("phase==='game'&&g.time>60")
        assert page.evaluate("""()=>{
           const rng=randomFrom(g.tanks[0].rngSeed);let x;
           for(let i=0;i<g.frame;i++)x=rng();
           const t=g.tanks[0];
           return Math.abs(g.tape.at(-1)[0].desired-Math.atan2(1,t.x+x-t.x))<1e-12;
        }""")
        page.click("#judge")
        page.click("#modActions .primary")
        wait(page, "()=>phase==='review'&&!$('advance').disabled")
        assert page.evaluate("history[0].reason==='manual'&&history[0].winner===-1")
    with run_app(pw) as page:
        enter(page, 2)
        assert page.evaluate("g.done&&g.reason==='manual'&&g.frame>3680")
    print("No timer >60s, multiple chunks, restored physics + private memory + RNG + manual draw PASS")


def verify_interruption(pw):
    # Terminate the child process created here. No external installation or real save folder is used.
    p, b, page = start(pw)
    try:
        enter(page, 3)
        page.fill("#seconds", "120")
        page.select_option("#hp", "8")
        play(page)
        wait(page, "()=>phase==='game'&&current.frames>80&&g.frame>current.frames")
        frame = page.evaluate("current.frames")
        p.terminate()
        p.wait(12)
    finally:
        close(p)
    heads = states()
    assert len(heads) == 10
    checkpoint = next(h for h in heads if h["slot"] == 3)
    assert checkpoint["stage"] == "game" and checkpoint["live"] >= frame
    with run_app(pw) as page:
        enter(page, 3)
        assert page.evaluate("phase==='game'&&paused&&g.frame") == checkpoint["live"]
        page.click("#pause")
        wait(page, "n=>g.frame>n+20", checkpoint["live"])
    print("Forced child process exit and recovered checkpoint PASS", checkpoint["live"])


if __name__ == "__main__":
    print("Testing", app, "in", folder)
    with sync_playwright() as pw:
        verify_season(pw)
        verify_no_timer(pw)
        verify_interruption(pw)
    print("All Windows tests passed.")
