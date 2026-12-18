// 每辆坦克只注册一份策略。直接用 <script> 加载，双击 HTML 就能运行。
'use strict';
const players = [];
function registerBot(bot) {
  if (!bot || typeof bot.decide !== 'function') throw Error('缺少 decide 函数');
  players.push(Object.freeze(bot));
}
