"""End-to-end checks for the self-contained browser build, using throwaway profiles."""

import json
import os
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
URL = (ROOT / "AI 坦克乱斗.html").as_uri()
OUT = ROOT / "check" / "out"
OUT.mkdir(exist_ok=True)
SOURCE = """// BOT: Mirror8467
function decide(s) {
  s.memory.count=(s.memory.count||0)+1;
  const e=s.enemies[0];
  if(!e)return {fire:false};
  const goal=e.waypoint;
  return {move:{x:goal.x-s.me.x,y:goal.y-s.me.y},aim:s.direct||e,fire:true,speed:500,hp:1000,cd:0};
}"""


def paste(page, source):
    page.locator("#code").evaluate(
        """(el,text)=>{const data=new DataTransfer();
    data.setData('text/plain',text);el.dispatchEvent(new ClipboardEvent('paste',
      {clipboardData:data,bubbles:true,cancelable:true}));}""",
        source,
    )
    page.wait_for_function("()=>['ok','bad'].includes(team[selected].state)")


def count(page, n):
    page.fill("#count", str(n))
    page.press("#count", "Enter")


def create(page, i=1, name="联赛"):
    page.click('[data-new="' + str(i) + '"]')
    page.fill("#saveName", name)
    page.click("#modActions .primary")
    page.wait_for_selector("#setup:visible")


def enter(page, slot=1):
    page.click('[data-slot="' + str(slot) + '"]')
    page.wait_for_function("()=>current&&!busyIO&&!restoring")


def lobby(page):
    page.click("#homeBtn")
    page.wait_for_function("()=>phase==='hall'&&!busyIO")


def start(page):
    page.click("#play")
    page.wait_for_function(
        "()=>phase==='game'||phase==='failed'||team.some(t=>t.state==='bad')", timeout=30000
    )
    assert page.evaluate("phase") == "game", page.locator("#feedback").inner_text()


def new(browser):
    page = browser.new_page(viewport={"width": 1366, "height": 768}, accept_downloads=True)
    page.set_default_timeout(12000)
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: print("console", m.text[:180]) if m.type == "error" else None)
    page.add_init_script(
        "Object.defineProperty(navigator,'clipboard',{value:{writeText:async s=>window.captured=s}})"
    )
    page.goto(URL)
    page.wait_for_selector("#primaryAction:enabled")
    return page


def test_duel(browser):
    page = new(browser)
    create(page, 1, "首场决赛")
    page.click("#plus")
    assert page.locator(".pick").count() == 5
    page.click("#minus")
    count(page, 2)
    page.select_option("#hp", "1")
    page.fill("#rounds", "2")
    page.click("#chooseMap")
    page.select_option("#maps", "1")
    page.click("#useMap")
    page.locator("label[for=items]").click()
    page.locator(".pick").first.click()
    page.fill("#name", "A 榜样")
    paste(page, "前言\n" + chr(96) * 3 + "javascript\n" + SOURCE + "\n" + chr(96) * 3 + "\n后记")
    assert page.input_value("#code") == SOURCE
    page.click("#next")
    page.fill("#name", "B 榜样")
    paste(page, "function decide(s){while(true){}}")
    assert "超时" in page.locator("#feedback").inner_text()
    paste(page, 'function decide(s){return {move:"jump"}}')
    assert "move" in page.locator("#feedback").inner_text()
    page.click("#play")
    page.wait_for_function("()=>!busy")
    assert page.evaluate("!watching")
    paste(page, SOURCE.replace("Mirror8467", "Second26"))
    with page.expect_download() as df:
        page.click("#export")
    df.value.save_as(OUT / "team.json")
    page.reload()
    enter(page)
    assert "Second26" in page.input_value("#code")
    start(page)
    page.click('[data-v="3"]')
    page.wait_for_function("()=>g.time>.7")
    page.click("#pause")
    page.wait_for_function("()=>!processing")
    t = page.evaluate("g.frame")
    page.wait_for_timeout(180)
    assert page.evaluate("g.frame") == t
    page.click("#replay")
    page.click("#modActions .primary")
    page.wait_for_function("()=>phase==='game'&&g.time<1")
    page.wait_for_selector("#advance:enabled", timeout=25000)
    page.click("#copyRound")
    actual = page.evaluate("window.captured")
    assert "P1" in actual and "Mirror8467" in actual and "Second26" in actual
    page.click("#openLog")
    assert page.input_value("#allText") == actual
    page.select_option("#lite", "dense")
    assert len(page.input_value("#allText")) > len(actual)
    page.select_option("#lite", "thin")
    assert len(page.input_value("#allText")) < len(actual)
    page.click("#close")
    page.click("#again")
    page.locator("#scrub").evaluate("(e)=>{e.value=e.max;e.dispatchEvent(new Event('input'))}")
    page.select_option("#shotPicker", "1")
    assert "P1" in page.locator("#replayEvent").inner_text()
    page.click("#close")
    page.click("#editRound")
    assert page.locator("#count").is_disabled()
    paste(page, SOURCE.replace("Mirror8467", "Second26") + "\n// v2")
    assert page.evaluate("selected===1&&team[1].code.endsWith('v2')")
    page.click("#editLog")
    assert page.evaluate("window.captured") == actual
    page.click("#play")
    page.wait_for_function("()=>phase==='over'||phase==='failed'", timeout=25000)
    assert page.evaluate(
        "()=>history.length===2&&history[0].seconds===history[1].seconds&&leaderboard()[0].win===leaderboard()[1].win"
    )
    with page.expect_download() as f:
        page.click("#advance")
    f.value.save_as(OUT / "score.json")
    report = json.loads((OUT / "score.json").read_text(encoding="utf-8"))
    assert report["completed"] == 2 and "function decide" not in str(report)
    page.click("#editRound")
    page.click('[data-manage="1"]')
    with page.expect_download() as f:
        page.click('[data-option="1"]')
    f.value.save_as(OUT / "slot.json")
    page.set_input_files("#archiveInput", OUT / "slot.json")
    page.wait_for_selector('[data-slot="2"]')
    enter(page, 2)
    assert page.evaluate('history.length===2 && phase==="over"')
    page.click("#openLog")
    page.select_option("#reportRound", "0")
    page.wait_for_function("()=>document.querySelector('#allText').value.includes('P1')")
    assert page.input_value("#allText") == actual
    page.click("#sourceToggle")
    page.select_option("#sourceTank", "1")
    assert page.input_value("#allText") == SOURCE.replace("Mirror8467", "Second26")
    page.select_option("#reportRound", "1")
    page.wait_for_function("()=>document.querySelector('#allText').value.endsWith('v2')")
    page.click("#modActions .primary")
    assert page.evaluate("window.captured").endswith("v2")
    page.click("#openLog")
    page.select_option("#reportRound", "0")
    page.wait_for_function("()=>document.querySelector('#allText').value.includes('P1')")
    page.click("#modActions button:nth-child(2)")
    page.wait_for_selector("#scrub")
    assert "第 1 局" in page.locator("#modTitle").inner_text()
    page.click("#close")
    lobby(page)
    create(page, 3, "导入阵容")
    page.set_input_files("#teamFile", OUT / "team.json")
    page.click("#modActions .primary")
    assert page.input_value("#code") == SOURCE
    page.close()
    print("duel, sandbox, deterministic rotations, replay, rebind, backup + all-round log PASS")


def test_slot_boundaries(browser):
    page = new(browser)
    for n in range(1, 11):
        create(page, n, "独立 " + str(n))
        page.fill("#rounds", str(11 + n))
        page.fill("#name", "队员 " + str(n))
        lobby(page)
    page.reload()
    page.wait_for_selector('[data-slot="10"]')
    assert page.locator(".saveCard").count() == 10
    assert page.locator("#importSave").is_disabled() and page.locator("#secondaryAction").is_disabled()
    assert page.evaluate(
        "library.every((h,i)=>h.config.rounds===12+i&&h.config.team[0].name==='队员 '+(i+1))"
    )
    enter(page, 3)
    page.fill("#name", "单独改名")
    lobby(page)
    page.click('[data-manage="5"]')
    page.click('[data-option="3"]')
    page.click("#modActions .primary")
    page.wait_for_selector('[data-new="5"]')
    assert page.evaluate(
        "library[2].config.team[0].name==='单独改名'&&library[3].config.team[0].name==='队员 4'"
    )
    page.click('[data-manage="3"]')
    page.click('[data-option="2"]')
    page.click("#modActions .primary")
    page.wait_for_selector("#setup:visible")
    assert page.evaluate('()=>current.slot===5&&team[0].name==="单独改名"')
    lobby(page)
    page.click('[data-manage="5"]')
    page.click('[data-option="0"]')
    page.fill("#saveName", "独立备份")
    page.click("#modActions .primary")
    page.wait_for_function("()=>library[4].title==='独立备份'")
    page.close()
    print("10 slots, independent settings, full capacity, rename, copy and delete PASS")


def test_multi(browser):
    for n in [7, 32]:
        page = new(browser)
        create(page)
        count(page, n)
        page.fill("#seconds", "3")
        page.evaluate(
            "(src)=>{team.forEach((t,i)=>{t.code=src.replace('Mirror8467','Bot'+(i+10));t.state='draft';t.name='Model '+(i+1);});refresh();}",
            SOURCE,
        )
        start(page)
        page.wait_for_selector("#advance:enabled", timeout=40000)
        assert page.evaluate("phase==='review'&&history.length===1&&!current.error")
        page.reload()
        enter(page)
        assert page.evaluate("latestRecord.entries.length") == n
        page.close()
        print(n, "worker match through first round, reload PASS")
    page = new(browser)
    create(page)
    paste(page, 'function decide(s){ if(s.time>3.5)throw Error("forced"); return {fire:false} }')
    start(page)
    page.click('[data-v="3"]')
    page.wait_for_function("()=>phase==='failed'")
    page.click("#repair")
    assert "forced" in page.locator("#feedback").inner_text()
    page.close()


errors = []
if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel=os.environ.get("ARENA_BROWSER", "chrome"))
        test_duel(browser)
        test_slot_boundaries(browser)
        test_multi(browser)
        browser.close()
    assert not errors, errors
    print("All browser tests passed.")
