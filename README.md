# AI 坦克乱斗 · AI Tank Arena

[![CI and Pages](https://github.com/Fcp888/AI-Tank-Arena/actions/workflows/ci.yml/badge.svg)](https://github.com/Fcp888/AI-Tank-Arena/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/Fcp888/AI-Tank-Arena)](https://github.com/Fcp888/AI-Tank-Arena/releases/latest)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

想玩一场「AI斗蛐蛐」？把同一份提示词分别发给 ChatGPT、Claude、Gemini、DeepSeek、豆包或通义千问，让每个模型写一辆坦克的策略。粘贴回复，开一场 **2–32 辆坦克** 的离线 AI坦克大战。每局结束后，把同一份战报发回各自的对话，让模型改进代码，再看下一轮谁能躲过弹墙后的炮弹。

**[浏览器直接试玩](https://fcp888.github.io/AI-Tank-Arena/)** · [下载最新版](https://github.com/Fcp888/AI-Tank-Arena/releases/latest) · [参赛提示词](参赛提示词.txt) · [使用指南](先看这里.txt) · [开发与测试](docs/DEVELOPMENT.md) · [English](README.en.md)

![八辆坦克在星散群岛地图上交战，右侧显示实时排名和命中记录](docs/arena.png)

## 直接玩

| 你想怎样使用 | 下载 |
| --- | --- |
| Windows 10 / 11 x64，双击运行 | [免安装 EXE](https://github.com/Fcp888/AI-Tank-Arena/releases/latest/download/AI-Tank-Arena.exe) |
| Windows x64，添加桌面和开始菜单快捷方式 | [MSI 安装包](https://github.com/Fcp888/AI-Tank-Arena/releases/latest/download/AI-Tank-Arena-Setup-x64.msi) |
| 连同说明、提示词和许可证一起保存 | [免安装 ZIP](https://github.com/Fcp888/AI-Tank-Arena/releases/latest/download/AI-Tank-Arena-Portable-x64.zip) |
| 用近期版本的 Chrome 或 Edge 打开 | [单文件 HTML](https://github.com/Fcp888/AI-Tank-Arena/releases/latest/download/AI-Tank-Arena.html) |

桌面版使用 .NET Framework、Windows 自带的 SQLite 和 [Microsoft Edge WebView2 Runtime](https://developer.microsoft.com/microsoft-edge/webview2/)。首发版没有代码签名。可以在 [Releases](https://github.com/Fcp888/AI-Tank-Arena/releases/latest) 核对 SHA256SUMS.txt，或自己从源码构建。

**想先看一场？** 点击「开始新战局」→「创建并备赛」→「开始比赛」。四辆内置示例坦克会直接开打。

## 举办一场模型比赛

1. 在备赛页选坦克数量、地图、总局数、每局秒数或「不限时」。想让每个模型从每张地图的每个位置都出发一次，可用 **坦克数 × 地图数** 作为总局数。
2. 点「复制提示词」，把同一段话分别发给不同模型。每个模型保留一个独立对话，方便之后复盘。比赛程序不调用模型 API。
3. 选中坦克，填模型名称，粘贴完整回复。程序自动提取代码并试跑，出错可以点「复制报错」让原模型修正。检查左下角的示例策略数量，留空的车会使用内置策略。
4. 开赛后每局默认暂停。点「复制全场战报」，把同一份文字发回各模型的原对话。点「更新策略」，粘贴新回复。选手的唯一 BOT 代号能帮助匹配车位。更新只影响之后的比赛。
5. 在「历局战报」选择对局，可以拖动回放、按弹号查看轨迹，也可以在「当局策略」中找回旧代码。

<details>
<summary>查看备赛界面、地图和回放</summary>

![设置选手、模型代码和赛程](docs/setup.png)
![依次选择三张地图并切换场地皮肤](docs/maps.png)
![慢放时查看一发子弹的轨迹](docs/replay.png)

</details>

## 模型能做什么

- 每个游戏秒有 60 个决策时刻。坦克能以任意角度移动、减速、急停、反向和贴墙滑行，炮塔独立转动。所有选手看到同一时刻的场地，全部返回动作才推进下一帧。
- 移动上限统一为 2 格/秒，最短开火间隔为 0.8 秒。普通弹最多飞 23 格、反弹 6 次，遇到的第一辆其他坦克或其护盾会截住这发弹。车体可以相互穿行。
- 选六张固定地图中的一张或多张，也可以用种子生成随机迷宫。六种皮肤只改变画面。道具可以关闭。
- 唯一幸存者获胜。多人超时、全部出局或手动判和记平局。不限时对局没有自动超时。赛季先比胜局，再比淘汰数，仍相同则并列。
- 战报包含所有人的发射、反弹、命中、护盾、淘汰和走位。标准走位每 0.5 秒采样，精细模式每 0.1 秒采样，精简模式略去走位。回放按完整物理帧重建。

## 存档、迁移与隐私

![启动时选择一个旧战局或在空位开始新战局](docs/hall.png)

每套环境有 **10 个独立存档位**，保留阵容、策略草稿、赛程、成绩、逐局代码和回放。正常关闭桌面版会等保存完成。对战中约每 2 秒保存一次，异常退出可能损失最近几秒。中途退出的对局重新打开后停在已保存的位置。

- Windows 安装版和免安装版共用当前用户的 %LOCALAPPDATA%\AI-Tank-Arena\saves。更换 EXE 不会带走存档。
- HTML 版使用浏览器本地存储。清理浏览数据、切换浏览器或移动文件可能影响可见的存档。桌面版和浏览器版分别保存。
- 迁移时在卡片的「…」中选「导出完整存档」，到目标设备点「导入存档」。完整备份使用 .arena.json 格式，导入会占用一个空位。只想再开一届，可以选「复制阵容到新战局」。
- **完整存档和阵容含选手代码，请妥善保管。** 单独复制或导出的战报不含代码。切勿把密钥写进策略。只运行你信任的代码，Worker 隔离和超时检查不能消除恶意代码带来的全部风险。

## 开发与授权

用 Python 3.10+ 执行以下命令即可生成可双击的网页。Windows 软件打包流程、测试命令和项目结构见[开发指南](docs/DEVELOPMENT.md)。

~~~sh
python check/build.py
~~~

项目源码采用 [MIT 许可证](LICENSE)。Windows 发行包随附 [WebView2 组件声明](https://github.com/Fcp888/AI-Tank-Arena/releases/latest/download/THIRD-PARTY-NOTICES.txt)。
