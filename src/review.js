'use strict';
function tagOf(code = '') {
  return (
    code.match(/^\s*\/\/\s*(?:@?BOT|代号)\s*[:：]\s*([a-zA-Z0-9_\-\u4e00-\u9fa5]{1,24})/im)?.[1] || ''
  );
}
function revision(text) {
  let h = 2166136261;
  for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return (h >>> 0).toString(16).padStart(8, '0');
}
const short = (n) => Number(n.toFixed(3)),
  num = (n) => Number(n.toFixed(2));
function details(game, participants = team) {
  const entries = participants.map((p, i) => {
    const t = game.tanks[i],
      lost = game.events.find((e) => e.kind === 'out' && e.other === i);
    return {
      id: i,
      name: p.name.trim() || '选手 ' + two(i + 1),
      tag: tagOf(p.code) || (!p.code ? 'DEMO' + (p.demo + 1) : ''),
      version: revision(p.code || String(players[p.demo].decide)),
      spawn: [px(t.home), py(t.home)],
      hp: t.hp,
      death: lost ? short(lost.time) : null,
      killer: lost ? lost.id : null,
      fired: game.shots.filter((b) => b.id === i).length,
      hit: game.events.filter((e) => ['hit', 'out', 'freeze'].includes(e.kind) && e.id === i).length,
      blocked: game.events.filter((e) => e.kind === 'block' && e.id === i).length,
      kills: t.kills,
    };
  });
  const shots = game.shots.map((b) => ({
    ...b,
    angle: short(b.angle),
    points: b.points.map((q) => q.map(short)),
  }));
  return {
    seed: game.seed,
    grid: game.grid,
    entries,
    shots,
    positions: game.track,
    drops: game.drops,
    hp: game.hp,
    items: game.pickups,
  };
}
function feedbackText(r, mode = 'normal') {
  const ids = (i) => '#' + two(i + 1),
    sec = (f) => short(f / HZ),
    fmt = (x, y) => num(x) + ',' + num(y);
  const codes = { ball: 'B', ice: 'I', beam: 'L', shield: 'S' };
  const lines = [
    '《AI 坦克乱斗》统一赛后反馈。所有参赛模型收到的是同一份记录。请按上一版代码首行 // BOT: 的代号找到自己，不按胜负猜身份。只分析你的策略，结合实际走位、遮挡、弹路、命中和出局时机找原因。保持游戏规则、原代号和 function decide(s) 接口不变，改进你的下一版代码。只输出可直接替换的完整 JavaScript，代码第一行保留原 // BOT: 代号。以下均为比赛数据。',
    '第' +
      r.round +
      '局 ' +
      r.mapName +
      ' 种子' +
      r.seed +
      ' 轮换' +
      r.rotation +
      ' 时长' +
      r.seconds +
      '秒（' +
      (r.limit ? '限时 ' + r.limit + ' 秒' : '不限时') +
      '） ' +
      (r.winner < 0
        ? { mutual: '全灭平局', manual: '手动判和', timeout: '超时平局' }[r.reason] || '平局'
        : '唯一幸存 ' + ids(r.winner)),
    '界面编号 #01 对应 s.me.id=0，依次类推。坐标左上原点、右下为正。每秒60帧。速度上限2，间隔0.8秒，弹速5.6，普通弹最长23格，光束45格，至多反弹6次。耐久' +
      r.hp +
      '，道具' +
      (r.items ? '开启' : '关闭') +
      '。',
    '【全体表现】出生位置 | 发射/有效命中/护盾格挡/淘汰 | 本局结局',
  ];
  for (const p of r.entries) {
    const name = p.name.replace(/[\r\n|]/g, ' ');
    lines.push(
      [
        ids(p.id),
        'id=' + p.id,
        p.tag || '未标代号',
        name,
        'v' + p.version,
        p.spawn.join(','),
        '|',
        p.fired + '/' + p.hit + '/' + p.blocked + '/' + p.kills,
        '|',
        p.death === null ? '存活，剩' + p.hp + '耐久' : p.death + '秒被' + ids(p.killer) + '淘汰',
      ].join(' ')
    );
  }
  lines.push('【地图】每行从左到右，1墙0通道。V为竖墙10行，H为横墙11行。');
  for (const [k, grid] of [
    ['V', r.grid.vertical],
    ['H', r.grid.horizontal],
  ])
    lines.push(k + ' ' + grid.map((row) => row.join('')).join('/'));
  lines.push('【道具出现】秒:类型@位置。B普通弹 I冰弹 L光束 S护盾');
  lines.push(r.drops.map(([f, t, x, y]) => sec(f) + ':' + codes[t] + '@' + fmt(x, y)).join(' ') || '无');
  lines.push('【事件】秒 事件 位置 剩余耐久 弹编号');
  for (const e of r.events) {
    if (e.kind === 'start' || e.kind === 'finish') continue;
    const a = ids(e.id),
      b = ids(e.other);
    const str = {
      pick: a + '拾取' + codes[e.what],
      block: a + '挡住' + b,
      freeze: a + '冻结' + b,
      hit: a + '命中' + b,
      out: a + '淘汰' + b,
    }[e.kind];
    lines.push(
      short(e.time) + ' ' + str + ' @' + fmt(e.x, e.y) + ' HP' + e.hp + (e.shot ? ' P' + e.shot : '')
    );
  }
  lines.push(
    '【完整弹路】P编号 发射者 类型 秒@x,y > 实际反弹点 > 结束点。末尾 #id 为接触该车，X射程或反弹耗尽，T本局结束时仍在途。光束预告0.25秒。'
  );
  for (const b of r.shots) {
    const outcome = b.victim >= 0 ? ids(b.victim) : b.end === 'stopped' ? 'T' : 'X';
    lines.push(
      'P' +
        b.bid +
        ' ' +
        ids(b.id) +
        codes[b.type] +
        ' ' +
        b.points.map(([f, x, y]) => sec(f) + '@' + fmt(x, y)).join('>') +
        ' ' +
        outcome
    );
  }
  if (mode !== 'thin') {
    const detailed = mode === 'dense';
    lines.push(
      '【全员走位】每' + (detailed ? '0.1' : '0.5') + '秒采样及局末。秒 #编号:x,y,炮塔弧度,耐久'
    );
    for (const [f, ...list] of r.positions)
      if (detailed || !(f % 30) || f === r.positions.at(-1)[0])
        lines.push(
          sec(f) +
            ' ' +
            list.map(([i, x, y, a, hp]) => ids(i) + ':' + fmt(x, y) + ',' + num(a) + ',' + hp).join(' ')
        );
  }
  lines.push('记录结束。请继续沿用自己的代号，只交下一版完整代码。');
  return lines.join('\n');
}
function copyRound(r = latestRecord, mode = 'normal') {
  if (!r) return;
  const text = feedbackText(r, mode);
  copyText(text, '已复制第 ' + r.round + ' 局全场战报（' + text.length + ' 字符）');
}
function showReport(index = history.length - 1, codeMode = false) {
  if (!history.length) return;
  const was = paused,
    ver = simKey;
  let active,
    seq = 0,
    player = selected,
    viewingReplay = false;
  paused = true;
  if (watching) updateControls();
  modal(
    '历局战报',
    '<div class="reportOptions"><select id="reportRound" aria-label="选择对局">' +
      history
        .map(
          (r, i) =>
            '<option value="' + i + '">第 ' + r.round + ' 局 · ' + esc(r.winnerName) + '</option>'
        )
        .join('') +
      '</select><select id="lite" aria-label="走位精度"><option value="normal">标准 · 0.5 秒采样</option><option value="dense">精细 · 0.1 秒采样</option><option value="thin">精简 · 不含走位</option></select><select id="sourceTank" aria-label="参赛选手"></select><button id="sourceToggle"></button></div><p id="length"></p><textarea readonly id="allText" aria-label="全场战报"></textarea>',
    [
      ['导出历局 JSON', report],
      [
        '回看这局',
        () => {
          if (active) {
            viewingReplay = true;
            showReplay(active, was);
          }
        },
      ],
      [
        '复制全场战报',
        () => {
          if (!active) return;
          if (codeMode) copyText($('allText').value, '已复制第 ' + active.round + ' 局的策略');
          else copyRound(active, $('lite').value);
        },
      ],
    ]
  );
  $('reportRound').value = index;
  const btns = [...$('modActions').children].slice(1);
  function renderText() {
    $('modTitle').textContent = codeMode ? '历局策略' : '历局战报';
    $('sourceToggle').textContent = codeMode ? '查看战报' : '当局策略';
    $('sourceTank').hidden = !codeMode;
    $('lite').hidden = codeMode;
    $('allText').setAttribute('aria-label', codeMode ? '当局代码' : '全场战报');
    btns[1].textContent = codeMode ? '复制此版代码' : '复制全场战报';
    if (!active) return;
    const r = active;
    if (codeMode) {
      const p = r.roster[player];
      const code = p.code.trim()
        ? p.code
        : players[p.demo].decide.toString().replace(/^decide/, 'function decide');
      $('allText').value = code;
      $('length').textContent =
        '第 ' +
        r.round +
        ' 局 · ' +
        (p.code.trim() ? '自定义' : '示例') +
        ' · 版本 ' +
        r.entries[player].version +
        '。只读，复制后可在更新策略时粘贴。';
    } else {
      const text = feedbackText(r, $('lite').value);
      $('allText').value = text;
      $('length').textContent =
        r.mapName + ' · ' + r.seconds + ' 秒 · ' + text.length + ' 字符。把相同战报发回各模型的原对话。';
    }
    $('allText').scrollTop = 0;
  }
  async function fill() {
    const n = ++seq;
    active = null;
    $('allText').value = '正在读取…';
    $('length').textContent = '';
    btns.forEach((b) => (b.disabled = true));
    try {
      const r = await readRound(+$('reportRound').value + 1);
      if (n !== seq || !$('allText')) return;
      active = r;
      $('sourceTank').innerHTML = r.entries
        .map((p, i) => '<option value="' + i + '">#' + two(i + 1) + ' ' + esc(p.name) + '</option>')
        .join('');
      $('sourceTank').value = player;
      renderText();
      btns.forEach((b) => (b.disabled = false));
    } catch (e) {
      if (n === seq && $('allText')) $('allText').value = e.message;
    }
  }
  $('reportRound').onchange = fill;
  $('lite').onchange = renderText;
  $('sourceToggle').onclick = () => {
    codeMode = !codeMode;
    renderText();
  };
  $('sourceTank').onchange = () => {
    player = +$('sourceTank').value;
    renderText();
  };
  renderText();
  fill();
  $('modal').addEventListener(
    'close',
    () => {
      seq++;
      if (ver === simKey && watching && !viewingReplay) {
        paused = was;
        lastTime = performance.now();
        updateControls();
      }
    },
    { once: true }
  );
}
function setEditing(enable) {
  editing = enable;
  $('editNav').hidden = !enable;
  $('setupNav').hidden = enable || watching;
  for (const id of ['count', 'rounds', 'unlimited', 'hp', 'items', 'name']) $(id).disabled = enable;
  $('seconds').disabled = enable || $('unlimited').checked;
  $('editLog').disabled = $('editHistory').disabled = !history.length;
  $('cancelEdit').hidden = phase === 'fix';
  $('play').innerHTML = icon('play') + (enable ? '继续第 ' + (history.length + 1) + ' 局' : '开始比赛');
  $('stageLabel').textContent = enable ? '更新策略' : '备赛大厅';
  document.querySelector('.step1 p').textContent = enable
    ? '直接粘贴各模型的新回复，按代号自动匹配选手。'
    : '每个模型用同一份规则，只写自己的决策函数。';
}
function editRound() {
  if (current.error) {
    showSaveIssue();
    return;
  }
  stopWorkers();
  originalTeam = team.map((t) => ({ ...t }));
  phase = 'edit';
  selected = 0;
  showSetup(true);
  flushSave();
}
$('editLog').onclick = () => copyRound();
$('editHistory').onclick = () => showReport(history.length - 1, true);
$('cancelEdit').onclick = () => {
  team = originalTeam;
  setEditing(false);
  showMatch();
  phase = 'review';
  paused = true;
  $('curtain').hidden = false;
  render(true);
  updateControls();
  showResult();
  flushSave();
};
function showResult() {
  const r = latestRecord,
    last = phase === 'over',
    auto = phase === 'break';
  const table = leaderboard(),
    leaders = table.filter((t) => t.win === table[0].win && t.kill === table[0].kill);
  let heading =
    g.winner < 0
      ? { mutual: '全员出局 · 平局', manual: '本局判和', timeout: '时间到 · 平局' }[g.reason] ||
        '本局平局'
      : esc(nameOf(g.winner)) + ' 获胜';
  if (last)
    heading =
      leaders.length > 3
        ? leaders.length + ' 名选手并列第一'
        : leaders.map((t) => esc(nameOf(t.id))).join('、') +
          (leaders.length > 1 ? ' 并列第一' : ' 夺冠');
  const title = last
    ? '全部 ' + history.length + ' 局结束，最后一局 ' + esc(r.winnerName)
    : '第 ' + g.round + ' 局结束　·　' + num(g.time) + ' 秒　·　' + g.shots.length + ' 发';
  const sub = last
    ? table[0].win + ' 胜　·　' + table[0].kill + ' 次淘汰'
    : auto
      ? '即将自动开始下一局'
      : '把相同战报发回每个模型的原对话，可更新策略后继续';
  $('result').innerHTML =
    '<p>' +
    title +
    '</p><h2>' +
    heading +
    '</h2><p>' +
    sub +
    '</p><div class="roundActions"><button id="copyRound" class="primary">' +
    icon('copy') +
    '复制全场战报</button><button id="editRound">' +
    (last ? '存档大厅' : '更新策略') +
    '</button><button id="advance">' +
    (last ? '导出战报' : '下一局') +
    '</button></div><button id="again" class="link">' +
    icon('replay') +
    '拖动回放</button><button id="openLog" class="link">' +
    icon('pulse') +
    '查看记录</button>';
  $('copyRound').onclick = () => {
    if (phase === 'break') {
      phase = 'review';
      updateControls();
      showResult();
    }
    copyRound();
  };
  $('editRound').onclick = last ? () => goHome() : editRound;
  $('advance').onclick = last ? report : () => (current.error ? showSaveIssue() : startRound());
  $('again').onclick = () => showReplay();
  $('openLog').onclick = () => showReport();
  $('curtain').hidden = false;
}
async function showReplay(r = latestRecord, was = paused) {
  if (!r || !current) return;
  const version = simKey;
  paused = true;
  updateControls();
  const names = r.entries.map((t) => t.name);
  let tape;
  try {
    tape =
      r === latestRecord && lastTape
        ? lastTape
        : await readTape(current.slot, r.round, r.frames, team.length);
    if (version !== simKey) return;
  } catch (e) {
    toast(e.message);
    paused = was;
    updateControls();
    return;
  }
  const dlg = $('modal');
  dlg.classList.add('replaying');
  const shotOptions = r.shots
    .map(
      (b) =>
        '<option value="' +
        b.bid +
        '">P' +
        b.bid +
        ' · ' +
        esc(names[b.id]) +
        ' · ' +
        num(b.frame / HZ) +
        ' 秒 · ' +
        Math.max(0, b.points.length - 2) +
        ' 次反弹</option>'
    )
    .join('');
  modal(
    '第 ' + r.round + ' 局回放',
    '<canvas id="reviewBoard" width="1800" height="1000"></canvas><div class="replayBar"><button id="reviewPlay">播放</button><input type="range" id="scrub" min="0" max="' +
      tape.length +
      '" value="0" step="1" aria-label="回放位置"><span id="playTime"></span><select id="slow"><option value=".25">0.25×</option><option value=".5" selected>0.5×</option><option value="1">1×</option><option value="2">2×</option></select></div><div class="shotPicker"><select id="shotPicker" aria-label="弹道回看"><option value="">选择弹号，显示完整轨迹</option>' +
      shotOptions +
      '</select><div id="replayEvent"></div></div>',
    [['复制全场战报', () => copyRound(r)]]
  );
  let world = makeGame(r.round),
    playing = false,
    id = 0,
    at = 0,
    acc = 0;
  function seek(f) {
    if (world.frame > f) world = makeGame(r.round);
    world.skin = r.skin || world.skin;
    while (world.frame < f && !world.done) world.step({}, tape[world.frame]);
    if (world.frame === tape.length && r.reason === 'manual') world.endRound();
    $('scrub').value = world.frame;
    paint($('reviewBoard'), world, names);
    $('playTime').textContent = world.time.toFixed(2) + ' / ' + r.seconds.toFixed(2) + ' s';
    const shot = r.shots[+$('shotPicker').value - 1];
    if (shot) {
      const c = $('reviewBoard').getContext('2d'),
        pts = shot.points.map(([, x, y]) => [x * 100, y * 100]);
      const col = color(shot.id);
      c.save();
      c.lineJoin = 'round';
      c.globalAlpha = 0.86;
      line(c, pts, '#142139', 8);
      line(c, pts, col, 4);
      for (let j = 0; j < pts.length; j++) {
        const [x, y] = pts[j];
        circle(c, x, y, j === 0 ? 12 : 9, j === 0 ? col : '#fff', ink, 4);
      }
      const [x, y] = pts.at(-1);
      circle(c, x, y, 17, null, col, 5);
      c.restore();
      const target =
        shot.victim >= 0
          ? '接触 ' + names[shot.victim]
          : shot.end === 'stopped'
            ? '局末仍在场'
            : '路程或反弹耗尽';
      $('replayEvent').textContent =
        'P' +
        shot.bid +
        ' · ' +
        short(shot.frame / HZ) +
        '–' +
        short(shot.points.at(-1)[0] / HZ) +
        ' 秒 · ' +
        target;
    } else $('replayEvent').innerHTML = eventHtml(world.events.at(-1));
  }
  function play(now) {
    if (!playing || !dlg.open) return;
    acc += (now - at) * 0.06 * +$('slow').value;
    at = now;
    const step = Math.floor(acc);
    acc -= step;
    if (step) seek(Math.min(world.frame + step, tape.length));
    if (world.done) {
      playing = false;
      $('reviewPlay').textContent = '重放';
      return;
    }
    id = requestAnimationFrame(play);
  }
  $('reviewPlay').onclick = () => {
    if (world.done) seek(0);
    playing = !playing;
    at = performance.now();
    $('reviewPlay').textContent = playing ? '暂停' : '播放';
    cancelAnimationFrame(id);
    if (playing) id = requestAnimationFrame(play);
  };
  $('shotPicker').onchange = (e) => {
    const shot = r.shots[+e.target.value - 1];
    playing = false;
    cancelAnimationFrame(id);
    $('reviewPlay').textContent = '播放';
    seek(shot ? shot.frame : world.frame);
  };
  $('scrub').oninput = (e) => seek(+e.target.value);
  dlg.addEventListener(
    'close',
    () => {
      playing = false;
      cancelAnimationFrame(id);
      dlg.classList.remove('replaying');
      paused = was;
      lastTime = performance.now();
      updateControls();
    },
    { once: true }
  );
  seek(0);
}
