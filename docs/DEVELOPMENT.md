# 开发、测试和打包

[返回首页](../README.md) · [策略输入和返回格式](../参赛提示词.txt)

## 从源码运行

在仓库根目录用 Python 3.10 或更新版本构建。网页打包只使用 Python 标准库，生成的 HTML 包含所有脚本、样式、内置策略和参赛提示词。用近期版本的 Chrome 或 Edge 打开 AI 坦克乱斗.html 即可，不需要启动服务器。

~~~sh
python check/build.py
~~~

## 为 Windows 打包

使用 Windows 10 或 11 x64。需要 Python 3.10+、.NET Framework 4.8 及其 64 位 C# 编译器、系统的 WinSQLite3，以及用于运行 WiX 工具的 .NET 运行时。开发环境使用 .NET 8 运行 WiX。运行桌面程序需要 Edge WebView2 Runtime。

~~~powershell
python desktop/build.py
~~~

只构建独立 EXE 时可运行以下命令，不依赖 WiX。

~~~powershell
python desktop/build.py --exe-only
~~~

完整打包会重建 HTML，从 NuGet 获取锁定版本的 Microsoft.Web.WebView2 和 WiX，核对各自 SHA-256，把依赖放进 .cache。之后会生成应用图标、编译 x64 程序、构建面向当前用户的 MSI，再打包 ZIP 和校验文件。免安装 EXE 内嵌游戏、加载器、托管组件和许可证。首次运行会在当前用户的本地应用数据目录准备 WebView2 加载器。

| dist 里的文件 | 用途 |
| --- | --- |
| AI-Tank-Arena.exe | Windows 免安装程序 |
| AI-Tank-Arena-Setup-x64.msi | 面向当前用户的安装包，创建桌面和开始菜单快捷方式 |
| AI-Tank-Arena-Portable-x64.zip | EXE、说明书、提示词和许可证 |
| AI-Tank-Arena.html | 单文件网页版 |
| THIRD-PARTY-NOTICES.txt | WebView2 的第三方声明 |
| SHA256SUMS.txt | 上述文件的 SHA-256 校验值 |

生成的图标和 WiX 调试文件留在本地。更改版本时同步更新桌面程序集、安装程序、应用清单、大厅版本和说明书。升级请保留 MSI 的 UpgradeCode。编译器和 MSI 会加入构建元数据，不同时间构建的二进制文件可能有不同哈希。

## 自动化测试

物理测试只需要 Node.js，开发时使用 Node 24。桌面和浏览器测试使用 Python Playwright 与已安装的 Google Chrome。可将环境变量 ARENA_BROWSER 设为 msedge 运行 Edge 浏览器测试。默认浏览器用户目录不会用于这些测试。

~~~sh
node check/fair.cjs
node check/seasons.cjs
python -m pip install playwright==1.52.0
python check/routing.py
python check/accept.py
python check/recovery.py
~~~

在 Windows 构建后，桌面测试会启动多次真正的游戏进程。请在有图形桌面的用户会话中运行。测试为每次执行创建独立的 LOCALAPPDATA，给测试进程打开仅供本机调试的 WebView2 端口，并在意外中断测试中终止自己创建的子进程。测试数据库和浏览器资料放在 check/out，关闭测试进程后可清理。

~~~powershell
python check/desktop.py
~~~

| 测试 | 主要检查 |
| --- | --- |
| fair.cjs | 360 个移动方向、限速、转向和开火、反弹上限、移动截弹、护盾、同策略轮换和逐帧重放 |
| seasons.cjs | 固定地图连通性、出生点轮换、限时与不限时、手动判和和唯一幸存者 |
| routing.py | 复制同一份提示词、按 BOT 代号找回选手、复制统一战报和续赛 |
| accept.py | 2–32 名选手、策略超时和运行时故障、跨局策略、回放、完整备份和十存档 |
| recovery.py | 浏览器快速关页、重新启动、并发写入冲突与损坏备份 |
| desktop.py | 真实 EXE 关闭和重开、第 3 局改稿后续赛、策略记忆、随机序列和中断恢复 |

## 修改游戏

| 文件 | 职责 |
| --- | --- |
| src/arena.js 与 src/maze.js | 固定物理步长、视野、碰撞、射线、地图和随机序列 |
| bots 与 src/roster.js | 内置示例策略 |
| src/sandbox.js | 在沙箱 iframe 创建的独立 Worker 中执行粘贴的策略，检查返回动作并限制超时 |
| src/app.js、src/ui.js、src/layout.html | 备赛、提示词、裁判、暂停、换码和局间状态 |
| src/garage.js、src/maps.js、src/draw.js 和 CSS | 存档大厅插画、地图选择、换肤和战场绘制 |
| src/session.js、src/store.js、src/library.js | 保存点、压缩、乐观并发检查、备份和恢复 |
| src/review.js | 战报、版本比对、历局回放与弹道展示 |
| desktop/Program.cs 和 Storage.cs | 本地窗口、WebView2、导出对话框和 SQLite 事务 |

每个决策帧先读取同一时刻的状态，收到所有存活且未冻结选手的返回值才移动。策略只提交 move、aim、fire，速度或耐久等自定义字段不会改变物理规则。策略应当是同步函数，不依赖真实时钟，跨帧状态放在 s.memory，随机数使用 s.random()。完整接口在参赛提示词里。

## 数据约定

- 头信息中保存配置、局次摘要、当前帧和策略草稿。每次写入比较修订号，防止过期窗口覆盖新数据。桌面版和浏览器版分别使用 SQLite 与 IndexedDB。
- 每 600 帧保存一块输入记录，用 Float64 记录归一化后的移动向量和目标朝向，另有开火标记。每局结束后单独保存参赛策略快照和战报。数据块经 gzip 压缩。
- 回放只重算物理，无需执行历史策略。恢复中断的对局时，点击继续会用历史观察数据逐批重建仍存活选手的记忆和随机状态。恢复时间取决于局长、选手数和策略复杂度。
- 物理算法和地图变化可能影响旧回放。修改这些规则时请评估兼容性，在需要时升级存档格式并保留旧格式读取或迁移路径。
- 完整备份包含源码。导入时会校验动作流并重算已完成的比赛结果，只写入空位。不要把自己的备份、数据库、模型密钥或录屏提交到公开仓库。
