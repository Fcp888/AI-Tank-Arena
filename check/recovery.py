"""Test a harsh browser exit and a stale copy of the same slot in a second tab."""

import os
import tempfile
from pathlib import Path

from accept import OUT, URL, create, enter, errors, lobby
from playwright.sync_api import sync_playwright

channel = os.environ.get("ARENA_BROWSER", "chrome")


def open_page(context):
    page = context.new_page()
    page.set_default_timeout(8000)
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(URL)
    page.wait_for_selector("#primaryAction:enabled")
    return page


def verify_immediate_exit(pw):
    profile = Path(tempfile.mkdtemp(prefix="web-", dir=OUT))
    for i in range(4):
        ctx = pw.chromium.launch_persistent_context(str(profile), channel=channel)
        try:
            page = open_page(ctx)
            if i == 0:
                create(page)
            else:
                enter(page)
                assert page.input_value("#name") == "新名称 " + str(i - 1)
                assert page.input_value("#code") == "// Draft " + str(i - 1)
            page.evaluate(
                """n=>{
                $('name').value='新名称 '+n;$('name').dispatchEvent(new Event('input'));
                $('code').value='// Draft '+n;$('code').dispatchEvent(new Event('input'));
            }""",
                i,
            )
            page.close(run_before_unload=True)
        finally:
            ctx.close()
    print("Restart browser with edits still in the write queue PASS")


def verify_conflict(pw):
    b = pw.chromium.launch(channel=channel)
    ctx = b.new_context()
    p = open_page(ctx)
    create(p)
    assert p.evaluate("flushSave()")
    q = open_page(ctx)
    enter(q)
    p.fill("#name", "已提交的名字")
    assert p.evaluate("flushSave()")
    q.fill("#name", "旧窗口中的名字")
    assert not q.evaluate("flushSave()")
    assert "另一个窗口" in q.evaluate("current.error")
    q.click("#saveLabel")
    q.click("#modActions button:nth-child(2)")
    q.click("#modActions .primary")
    q.wait_for_selector('[data-slot="1"]')
    enter(q)
    assert q.input_value("#name") == "已提交的名字"
    lobby(q)
    q.set_input_files(
        "#archiveInput",
        {"name": "invalid.arena.json", "mimeType": "application/json", "buffer": b'{"format":"broken"}'},
    )
    q.wait_for_selector("#modal[open]")
    assert "没有覆盖" in q.locator("#modContent").inner_text()
    q.click("#close")
    assert q.locator(".saveCard").count() == 1
    assert q.evaluate("library[0].config.team[0].name") == "已提交的名字"
    b.close()
    print("Concurrent writers blocked, discard, damaged backup rejected PASS")


if __name__ == "__main__":
    with sync_playwright() as pw:
        verify_immediate_exit(pw)
        verify_conflict(pw)
    assert not errors, errors
