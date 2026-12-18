"""Assemble the standalone UTF-8 game. No JavaScript bundler or web server required."""

from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def read(path):
    return (ROOT / path).read_text(encoding="utf-8-sig")


def build():
    scripts = [
        "src/roster.js",
        *sorted((ROOT / "bots").glob("*.js")),
        "src/maze.js",
        "src/arena.js",
        "src/sandbox.js",
        "src/draw.js",
        "src/store.js",
        "src/ui.js",
        "src/maps.js",
        "src/app.js",
        "src/review.js",
        "src/session.js",
        "src/garage.js",
        "src/library.js",
    ]
    css = "\n".join(read(f"src/{name}.css") for name in ("app", "watch", "library"))
    code = "\n".join(read(file) for file in scripts)
    prompt = read("参赛提示词.txt").strip()
    for part in [code, prompt]:
        if "</script" in part.lower():
            raise ValueError("Unexpected closing script tag in input")
    html = (
        read("src/layout.html")
        .replace("@@CSS@@", css)
        .replace("@@PROMPT@@", prompt)
        .replace("@@JS@@", code)
    )
    notice = "<!--\n" + read("LICENSE").strip() + "\n-->"
    html = html.replace("<!doctype html>", "<!doctype html>\n" + notice, 1)
    out = ROOT / "AI 坦克乱斗.html"
    out.write_text(html, encoding="utf-8", newline="\n")
    print("HTML:", out.name, out.stat().st_size)


if __name__ == "__main__":
    build()
