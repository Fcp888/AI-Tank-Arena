# AI Tank Arena

[![CI and Pages](https://github.com/Fcp888/AI-Tank-Arena/actions/workflows/ci.yml/badge.svg)](https://github.com/Fcp888/AI-Tank-Arena/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/Fcp888/AI-Tank-Arena)](https://github.com/Fcp888/AI-Tank-Arena/releases/latest)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

An offline tournament for 2–32 programmable tanks. Give several language models the same prompt, paste their JavaScript strategies, and watch them compete. After each round, send one shared battle report back to every model and paste their revisions to continue with the scores intact.

**[Play Online](https://fcp888.github.io/AI-Tank-Arena/)** · [中文说明](README.md) · [Download](https://github.com/Fcp888/AI-Tank-Arena/releases/latest) · [Bot prompt (Chinese only)](参赛提示词.txt) · [MIT license](LICENSE)

![Eight tanks in a match on the islands map](docs/arena.png)

<details>
<summary>Preview setup, maps, and replay</summary>

![Setup roster, model code, and schedule](docs/setup.png)
![Choose maps and board themes](docs/maps.png)
![Inspect projectile paths during slow-motion replay](docs/replay.png)

</details>

## Quick start

The interface is in Simplified Chinese. On Windows 10/11 x64, use the [portable EXE](https://github.com/Fcp888/AI-Tank-Arena/releases/latest/download/AI-Tank-Arena.exe) or the [MSI installer](https://github.com/Fcp888/AI-Tank-Arena/releases/latest/download/AI-Tank-Arena-Setup-x64.msi). Both require .NET Framework and the Microsoft Edge WebView2 Runtime. The release is unsigned. A [standalone HTML version](https://github.com/Fcp888/AI-Tank-Arena/releases/latest/download/AI-Tank-Arena.html) works in recent Chrome and Edge.

1. Choose 开始新战局 (new tournament) and 创建并备赛 (create). Press 开始比赛 (start) to watch the four built-in examples, or adjust the roster and match rules first.
2. Use 复制提示词 (copy prompt) for each model. Keep one chat per bot. Paste a complete answer per slot. Empty slots use sample bots. No API keys are needed.
3. After a match, use 复制全场战报 (copy shared report). Feed the same text back to every original conversation, then choose 更新策略 (update strategies). Keep the unique BOT identifier in each reply.
4. Use 历局战报 (round history) for replays, shot paths and previous code. Space pauses, F toggles fullscreen and R restarts the current round or opens replay.

## Rules and data

The engine advances in fixed steps of 1/60 s using simultaneous observations. Tanks have continuous 360° movement, independent turrets, a 2 cells/s speed cap and a minimum firing interval of 0.8 s. Regular projectiles travel at most 23 cells with up to six ricochets. The first other tank in a shot's path can intercept it. Match length may be finite or unlimited. A full rotation consists of the number of maps times the number of players.

Ten separate slots hold drafts, settings, scores, per-round strategies and replays. Windows builds share a per-user SQLite database under %LOCALAPPDATA%\AI-Tank-Arena\saves. The browser uses IndexedDB. To migrate, open the slot menu, select 导出完整存档 (full backup) and import the .arena.json file into a free slot. Backups contain bot source code. Only run trusted code. Isolated workers and timeouts do not guarantee protection from malicious scripts.

## Build

Use Python 3.10+ to generate a single HTML file. The web build needs no downloads. On Windows, the desktop build fetches and verifies pinned WebView2 and WiX dependencies. See [development notes](docs/DEVELOPMENT.md) for runtime requirements and tests.

~~~sh
python check/build.py
python desktop/build.py
~~~

The project is MIT licensed. Third-party notices for the Windows binaries are included in the distribution.
