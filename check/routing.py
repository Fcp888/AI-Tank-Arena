import os
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]

with sync_playwright() as p:
    b = p.chromium.launch(channel=os.environ.get("ARENA_BROWSER", "chrome"))
    page = b.new_page(viewport={"width": 1440, "height": 890})
    page.set_default_timeout(11000)
    page.add_init_script(
        """Object.defineProperty(navigator,'clipboard',{value:{writeText:async s=>{window.captured=s}}})"""
    )
    page.goto((ROOT / "AI 坦克乱斗.html").as_uri())
    page.click('[data-new="1"]')
    page.click("#modActions .primary")
    page.click("#copy")
    t = page.evaluate("window.captured")
    assert t.startswith((ROOT / "参赛提示词.txt").read_text(encoding="utf-8-sig").strip()) and "180 秒" in t
    page.locator("#count").fill("3")
    page.locator("#count").press("Enter")
    page.select_option("#hp", "1")
    page.fill("#seconds", "6")
    page.click("#chooseMap")
    page.select_option("#maps", "1")
    page.click("#useMap")

    def paste(text):
        page.locator("#code").evaluate(
            """(el,code)=>{const t=new DataTransfer();t.setData('text/plain',code);
              el.dispatchEvent(new ClipboardEvent('paste',{clipboardData:t,cancelable:true,bubbles:true}));}""",
            text,
        )
        page.wait_for_function("()=>team[selected].state==='ok'")

    codes = []
    for i, tag in enumerate(["Cedar4871", "Berry4733", "Orange3636"]):
        page.locator(".pick").nth(i).click()
        code = page.evaluate(
            "(i)=>'// BOT: '+['Cedar4871','Berry4733','Orange3636'][i]+'\\nfunction '+players[i].decide.toString()",
            i,
        )
        paste(code)
        codes.append(code)
        assert page.locator("#name").input_value() == tag
    page.click("#play")
    page.click('[data-v="3"]')
    page.wait_for_function("()=>phase==='review'", timeout=44000)
    page.click("#copyRound")
    feedback = page.evaluate("window.captured")
    assert "Cedar4871" in feedback and "Orange3636" in feedback and "P1" in feedback
    page.click("#editRound")
    paste(codes[2] + "\n// next")
    assert page.evaluate("selected===2 && team[2].code.endsWith('next')")
    assert page.locator("#rounds").is_disabled()
    page.click("#chooseMap")
    assert not page.is_visible("#mapTabs")
    page.click("#closeMap")
    page.click("#editLog")
    assert page.evaluate("window.captured") == feedback
    page.click("#play")
    page.wait_for_function("()=>phase==='game'&&g.round===2", timeout=5000)
    assert page.evaluate("history.length===1&&g.round===2")
    print(
        "Prompt, 3 custom tags, neutral feedback, paste-to-correct-tank, continue with score PASS",
        len(feedback),
    )
    b.close()
