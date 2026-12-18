'use strict';
let busy = false;
const runningChecks = new WeakMap();
function trialStates(i) {
  const g = makeGame(editing ? history.length + 1 : 1),
    t = g.tanks[i],
    states = [g.snapshot(t)];
  for (let f = 1; f <= 155 && !g.done; f++) {
    g.step();
    if (f % 20 === 0 && t.alive) states.push(g.snapshot(t));
  }
  const first = states[0],
    e = first.enemies[0];
  const close = { ...e, visible: true, x: first.me.x + 0.5, y: first.me.y, dist: 0.5, steps: 1 };
  states.push({ ...first, enemies: [close], direct: close, threat: 0.1, items: [], cooldown: 0 });
  states.push({ ...first, enemies: [{ ...e, visible: false }], direct: null, items: [], cooldown: 0 });
  return states;
}
async function test(p, force = false) {
  const i = team.indexOf(p),
    session = current;
  if (i < 0) return false;
  if (!p.code.trim()) {
    p.state = 'demo';
    return true;
  }
  const code = extractCode(p.code);
  if (!force && p.state === 'ok' && p.code === code) return true;
  const pending = runningChecks.get(p);
  if (pending && pending.code === code) return pending.done;
  p.code = code;
  p.state = 'busy';
  p.error = '';
  if (team[selected] === p) {
    $('code').value = code;
    feedback();
  }
  roster();
  save();
  const key = 'test-' + ++testing;
  const done = (async () => {
    try {
      await pool.start(key, code, 905);
      if (session !== current || team[i] !== p || p.code !== code) return false;
      const samples = trialStates(i);
      await pool.run(key, samples);
      if (session !== current || team[i] !== p || p.code !== code) return false;
      const oldTag = editing ? tagOf(originalTeam[i]?.code) : '';
      const tag = tagOf(code);
      if (oldTag && tag !== oldTag)
        throw Error('此位置的代号是 ' + oldTag + '，请核对选手或请模型保留原代号。');
      p.state = 'ok';
      return true;
    } catch (err) {
      if (session !== current || team[i] !== p || p.code !== code) return false;
      p.state = 'bad';
      p.error = err.message;
      return false;
    } finally {
      pool.stop(key);
      if (runningChecks.get(p)?.code === code) runningChecks.delete(p);
      if (session === current && team.includes(p)) {
        if (p.state === 'busy' && !runningChecks.has(p)) p.state = 'draft';
        if (team[selected] === p) feedback();
        roster();
        save();
      }
    }
  })();
  runningChecks.set(p, { code, done });
  return done;
}
function changeCode(text, auto) {
  if (!current || !team.length || watching || busyIO) return;
  if (text.length > 100000) {
    $('code').value = team[selected].code;
    toast('单辆策略最多 10 万字符，请让模型缩短后再粘贴。');
    return;
  }
  if (auto && editing && tagOf(text)) {
    const tag = tagOf(text);
    const slots = originalTeam.map((bot, i) => (tagOf(bot.code) === tag ? i : -1)).filter((i) => i >= 0);
    if (slots.length === 1 && selected !== slots[0]) {
      selectBot(slots[0]);
      toast('按代号 ' + tag + ' 更新了第 ' + (selected + 1) + ' 辆');
    }
  }
  const p = team[selected];
  p.code = text;
  p.state = text.trim() ? 'draft' : 'demo';
  p.error = '';
  if (auto) $('code').value = text;
  if (auto && !editing && tagOf(text) && (p.name === newPlayer(selected).name || !p.name.trim())) {
    p.name = tagOf(text);
    $('name').value = p.name;
    $('name').style.width = clamp(p.name.length + 2, 6, 21) + 'ch';
  }
  feedback();
  roster();
  save();
  const n = team.filter((t) => t.code.trim()).length;
  $('footL').textContent = '自定义策略 ' + n + ' 辆　/　示例策略 ' + (team.length - n) + ' 辆';
  if (auto && text.trim()) test(p);
}
$('code').oninput = (e) => changeCode(e.target.value, false);
$('code').onpaste = (e) => {
  const s = e.clipboardData.getData('text/plain');
  if (!s.trim()) return;
  if (
    !team[selected].code.trim() ||
    /(?:function\s+decide\s*\(|(?:const|let|var)\s+decide\s*=)/.test(s)
  ) {
    e.preventDefault();
    changeCode(extractCode(s), true);
  }
};
$('code').onblur = () => {
  const p = team[selected];
  if (p?.state === 'draft' && !busyIO) test(p);
};
$('fileOpen').onclick = () => $('codeFile').click();
async function readStrategy(file) {
  if (!file || !/\.(js|txt|md)$/i.test(file.name) || file.size > 200000) {
    toast('请选择 200 KB 以内的 JS、TXT 或 MD 文件');
    return;
  }
  const s = current,
    p = team[selected];
  try {
    const content = await file.text();
    if (s === current && team[selected] === p) changeCode(extractCode(content), true);
  } catch {
    toast('读取失败，请直接粘贴回复。');
  }
}
$('codeFile').onchange = (e) => {
  readStrategy(e.target.files[0]);
  e.target.value = '';
};
$('code').ondragover = (e) => e.preventDefault();
$('code').ondrop = (e) => {
  if (e.dataTransfer.files.length) {
    e.preventDefault();
    readStrategy(e.dataTransfer.files[0]);
  }
};
$('clear').onclick = () => {
  if (team[selected].code)
    modal('清空这辆车的代码', '清空后会恢复为示例策略，其他选手不变。', [
      ['取消', () => {}],
      ['清空', () => changeCode('', true)],
    ]);
};
$('check').onclick = async () => {
  const p = team[selected];
  if (!p.code.trim()) {
    toast('当前是内置示例，直接开始比赛即可');
    return;
  }
  if (await test(p, true)) toast('试跑通过');
};
let g = null,
  history = [],
  speed = 1,
  paused = false,
  watching = false,
  phase = 'lobby',
  simKey = 0,
  activeKeys = [],
  processing = false,
  lastTime = 0,
  accum = 0,
  wait = 0,
  seen = 0;
let sound = false,
  audioCtx = null;
const totalRounds = () => settings().rounds;
function lock(locked) {
  busy = locked;
  $('homeBtn').disabled = locked;
  $('setup').inert = locked;
  $('setupNav').inert = $('editNav').inert = locked;
  $('play').innerHTML =
    icon('play') +
    (locked ? '正在检查…' : editing ? '继续第 ' + (history.length + 1) + ' 局' : '开始比赛');
}
async function startMatch() {
  if (busy || watching || busyIO || !current) return;
  if (!$('rounds').reportValidity() || !$('seconds').reportValidity()) return;
  if (current.error && !(await flushSave())) {
    showSaveIssue();
    return;
  }
  lock(true);
  try {
    const results = await Promise.all(team.map((p) => test(p, true)));
    const bad = results.findIndex((v) => !v);
    if (bad !== -1) {
      selectBot(bad);
      toast('第 ' + (bad + 1) + ' 辆需要修正，点“复制报错”发给原模型');
      return;
    }
    if (!editing) {
      history = [];
      latestRecord = null;
      lastTape = null;
      setSpeed(1);
    } else setEditing(false);
    showMatch();
    await startRound();
  } finally {
    lock(false);
  }
}
$('play').onclick = startMatch;
function stopWorkers() {
  simKey++;
  for (const k of activeKeys) if (k) pool.stop(k);
  activeKeys = [];
  processing = false;
}
function showMatch() {
  watching = true;
  document.body.classList.add('match');
  $('setup').hidden = $('setupNav').hidden = $('editNav').hidden = true;
  $('watch').hidden = $('watchNav').hidden = false;
  document.title = 'AI 坦克乱斗 · 观战';
  $('stageLabel').textContent = '比赛实况';
  $('board').width = 1800;
  $('board').height = 1000;
  $('footR').textContent = '空格 暂停 / 继续　·　R 重开 / 回放　·　F 全屏';
  window.scrollTo(0, 0);
}
function showSetup(isEdit) {
  watching = false;
  paused = true;
  document.body.classList.remove('match');
  $('setup').hidden = false;
  $('watch').hidden = $('watchNav').hidden = true;
  setEditing(isEdit);
  document.title = 'AI 坦克乱斗 · ' + (isEdit ? '更新策略' : '备赛大厅');
  refresh();
  window.scrollTo(0, 0);
}
function runtimeFailure(i, err, version) {
  if (version !== simKey) return;
  const p = team[i];
  p.error = '第 ' + g.round + ' 局 ' + g.time.toFixed(2) + ' 秒，' + err.message;
  p.state = 'bad';
  paused = true;
  stopWorkers();
  phase = 'failed';
  updateControls();
  $('curtain').hidden = false;
  $('result').innerHTML =
    '<h2>' +
    esc(nameOf(i)) +
    ' 运行出错</h2><p>本局作废，没有替换选手策略。</p><p>' +
    esc(p.error) +
    '</p><button id="repair" class="primary">返回修正代码</button>';
  flushSave();
  $('repair').onclick = () => {
    selected = i;
    originalTeam = team.map((t) => ({ ...t }));
    phase = 'fix';
    showSetup(true);
  };
}
async function launchPlayers(game, version) {
  await Promise.all(
    team.map(async (p, i) => {
      if (!p.code.trim() || !game.tanks[i].alive) return;
      const key = 'game-' + version + '-' + i;
      activeKeys[i] = key;
      try {
        await pool.start(key, p.code, game.tanks[i].rngSeed);
      } catch (err) {
        throw { i, err };
      }
    })
  );
}
async function startRound() {
  if (phase === 'loading' || phase === 'sealing' || restoring || busyIO || !current) return;
  if (current.error) {
    showSaveIssue();
    return;
  }
  stopWorkers();
  const version = simKey;
  g = makeGame(history.length + 1);
  phase = 'loading';
  paused = true;
  resumeNeeded = false;
  accum = 0;
  seen = 0;
  wait = 0;
  $('curtain').hidden = true;
  updateControls();
  render(true);
  try {
    const write = flushSave();
    await launchPlayers(g, version);
    const ok = await write;
    if (simKey !== version) return;
    phase = 'game';
    paused = !ok;
    lastTime = performance.now();
    updateControls();
    render(true);
    if (!ok) showSaveIssue();
  } catch ({ i, err }) {
    runtimeFailure(i, err, version);
  }
}
// Rebuild private worker memory by feeding prior observations in batches. The saved
// actions, not the return values of this warm-up, are used for all historical physics.
async function resumeGame() {
  const version = simKey;
  phase = 'warming';
  paused = true;
  updateControls();
  try {
    await launchPlayers(g, version);
    if (version !== simKey) return;
    const temp = makeGame(g.round);
    const live = g.tanks.filter((t) => t.alive);
    const block = Math.max(8, Math.min(90, Math.floor(800 / live.length)));
    while (temp.frame < g.frame) {
      const upto = Math.min(temp.frame + block, g.frame),
        states = team.map(() => []);
      while (temp.frame < upto) {
        for (const { id } of live) {
          const t = temp.tanks[id];
          if (t.freeze) continue;
          if (activeKeys[id]) states[id].push(temp.snapshot(t));
          else temp.decide(t);
        }
        temp.step({}, g.tape[temp.frame]);
      }
      await Promise.all(
        states.map(async (data, i) => {
          if (!data.length) return;
          try {
            await pool.run(activeKeys[i], data);
          } catch (err) {
            throw { i, err };
          }
        })
      );
      if (version !== simKey) return;
      $('live').textContent = '恢复中 ' + Math.floor((100 * temp.frame) / g.frame) + '%';
      if (!activeKeys.length && temp.frame % (block * 12) === 0) await delayPaint();
      if (version !== simKey) return;
    }
    for (const { id } of live) {
      g.tanks[id].rng = temp.tanks[id].rng;
      g.tanks[id].memory = temp.tanks[id].memory;
    }
    phase = 'game';
    resumeNeeded = false;
    paused = false;
    lastTime = performance.now();
    updateControls();
  } catch (problem) {
    runtimeFailure(problem.i ?? 0, problem.err || problem, version);
  }
}
async function finishRound() {
  if (phase === 'sealing' || history.length >= g.round) return;
  stopWorkers();
  resumeNeeded = false;
  latestRecord = sessionRecord(g);
  lastTape = g.tape;
  history.push(summaryOf(latestRecord));
  const last = history.length >= totalRounds();
  phase = last ? 'over' : 'review';
  paused = true;
  wait = 3;
  render(true);
  updateControls();
  showResult();
  $('advance').disabled = $('editRound').disabled = true;
  const ok = await flushSave();
  if (!watching) return;
  if ($('advance')) $('advance').disabled = $('editRound').disabled = false;
  if (!ok) {
    showSaveIssue();
    return;
  }
  if (!last && !settings().review && phase === 'review' && !$('modal').open) {
    phase = 'break';
    paused = false;
    updateControls();
    showResult();
  }
}
function leaderboard() {
  const list = team.map((_, id) => ({ id, win: 0, kill: 0 }));
  for (const r of history) {
    if (r.winner >= 0) list[r.winner].win++;
    r.kills.forEach((n, i) => (list[i].kill += n));
  }
  if (g && history.length < g.round && phase !== 'failed')
    for (const t of g.tanks) list[t.id].kill += t.kills;
  return list.sort((a, b) => b.win - a.win || b.kill - a.kill || a.id - b.id);
}
async function report() {
  const completed = team.map((_, i) => ({
    id: i,
    number: i + 1,
    name: nameOf(i),
    strategy: team[i].code.trim() ? '自定义' : '示例',
    wins: 0,
    kills: 0,
  }));
  for (const r of history) {
    if (r.winner >= 0) completed[r.winner].wins++;
    r.kills.forEach((k, i) => (completed[i].kills += k));
  }
  completed.sort((a, b) => b.wins - a.wins || b.kills - a.kills);
  const rounds = [];
  const slot = current.slot,
    config = settings(),
    n = history.length;
  try {
    for (let i = 1; i <= n; i++) {
      const { roster, ...record } = await readRecord(i, slot);
      rounds.push(record);
    }
    download('AI坦克战报-' + n + '局.json', {
      settings: config,
      total: config.rounds,
      completed: n,
      ranking: completed,
      rounds,
    });
  } catch (e) {
    toast('导出失败　' + e.message);
  }
}
$('scoreFile').onclick = () => showReport();
function tone(hz, ms, vol = 0.035) {
  if (!sound || !audioCtx) return;
  const ac = audioCtx,
    o = ac.createOscillator(),
    a = ac.createGain();
  o.type = 'triangle';
  o.frequency.value = hz;
  o.frequency.exponentialRampToValueAtTime(hz * 0.53, ac.currentTime + ms);
  a.gain.setValueAtTime(vol, ac.currentTime);
  a.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + ms);
  o.connect(a);
  a.connect(ac.destination);
  o.start();
  o.stop(ac.currentTime + ms);
}
function eventHtml(e) {
  const paintName = (i) => '<b style="color:' + color(i) + '">' + esc(nameOf(i)) + '</b>';
  const a = e.id >= 0 ? paintName(e.id) : '',
    b = e.other >= 0 ? paintName(e.other) : '';
  const lines = {
    start: team.length + ' 辆坦克入场',
    pick: a + ' 获得' + itemNames[e.what],
    block: a + ' 的护盾生效',
    freeze: a + ' 冻结了 ' + b,
    hit: a + ' 命中 ' + b,
    out: a + (e.what === 'beam' ? ' 用激光淘汰 ' : ' 淘汰 ') + b,
    finish: a ? a + ' 赢得本局' : '本局平局',
  };
  return '<div class="event"><time>' + clock(e.time) + '</time><span>' + lines[e.kind] + '</span></div>';
}
function render(force = false) {
  paint(
    $('board'),
    g,
    team.map((_, i) => nameOf(i))
  );
  $('time').textContent = g.limit
    ? clock(Math.max(0, Math.ceil(g.limit - g.time)))
    : '∞ ' + clock(g.time);
  if (!force && seen === g.events.length) return;
  for (const e of g.events.slice(seen)) {
    if (e.kind === 'out') tone(175, 0.34, 0.07);
    else if (e.kind === 'pick') tone(880, 0.19);
    else if (e.kind === 'hit' || e.kind === 'block') tone(270, 0.14);
    else if (e.kind === 'finish') tone(1046, 0.45);
  }
  seen = g.events.length;
  const alive = g.tanks.filter((t) => t.alive).length;
  $('alive').textContent = '存活 ' + alive + ' / ' + team.length;
  $('round').textContent = '第 ' + two(g.round) + ' / ' + two(totalRounds()) + ' 局';
  $('footL').textContent =
    g.mapTitle + '　·　轮换 ' + (g.rotation + 1) + ' / ' + team.length + '　·　种子 ' + g.seed;
  $('log').innerHTML = g.events.slice(-18).reverse().map(eventHtml).join('');
  const table = leaderboard();
  let rank = 1;
  const scroll = $('ranks').scrollTop;
  $('ranks').innerHTML = table
    .map((v, i) => {
      const t = g.tanks[v.id],
        p = table[i - 1];
      if (p && (p.win !== v.win || p.kill !== v.kill)) rank = i + 1;
      const hp = Array.from(
        { length: g.hp },
        (_, k) => '<b style="--t:' + (k < t.hp ? color(t.id) : '#53617a') + '"></b>'
      ).join('');
      const label = (team.length > 12 ? two(v.id + 1) + ' ' : '') + nameOf(v.id);
      return (
        '<div class="scoreLine"><span>' +
        two(rank) +
        '</span><span class="' +
        (t.alive || phase === 'over' ? '' : 'out') +
        '"><canvas width="90" height="90"></canvas><div><strong title="' +
        esc(label) +
        '">' +
        esc(label) +
        '</strong>' +
        (phase === 'over' ? '' : '<small>' + hp + '</small>') +
        '</div></span><span>' +
        v.win +
        '</span><span>' +
        v.kill +
        '</span></div>'
      );
    })
    .join('');
  $('ranks').scrollTop = scroll;
  $('ranks')
    .querySelectorAll('canvas')
    .forEach((can, i) => portrait(can, table[i].id));
  sizeSide();
}
function sizeSide() {
  if (watching)
    document.querySelector('aside').style.height = document.querySelector('.arena').offsetHeight + 'px';
}
window.addEventListener('resize', sizeSide);
function setSpeed(n) {
  speed = n;
  for (const el of $('rates').children) el.classList.toggle('active', +el.dataset.v === n);
}
function updateControls() {
  $('live').textContent =
    {
      game: paused ? '已暂停' : '对战中',
      loading: '准备中',
      warming: '恢复中',
      break: paused ? '已暂停' : '局间休息',
      review: '复盘中',
      failed: '已中止',
      over: '已结束',
    }[phase] || '准备中';
  $('pause').disabled = !['game', 'break'].includes(phase);
  $('judge').disabled = phase !== 'game';
  $('pause').innerHTML = paused ? icon('play') + '继续' : icon('pause') + '暂停';
  $('replay').disabled = ['failed', 'loading', 'warming'].includes(phase);
  $('replay').innerHTML = icon('replay') + (g.done ? '本局回放' : '重开本局');
  $('scoreFile').disabled = !history.length;
}
function togglePause() {
  if (!watching || $('pause').disabled) return;
  if (current.error) {
    showSaveIssue();
    return;
  }
  if (resumeNeeded) return resumeGame();
  paused = !paused;
  lastTime = performance.now();
  updateControls();
  if (paused) stabilize();
}
$('pause').onclick = togglePause;
$('rates').onclick = (e) => {
  if (e.target.dataset.v) setSpeed(+e.target.dataset.v);
};
function gameAction(title, body, label, fn) {
  const was = paused,
    ver = simKey;
  paused = true;
  updateControls();
  let accepted = false;
  modal(title, body, [
    ['取消', () => {}],
    [
      label,
      async () => {
        accepted = true;
        while (processing) await delayPaint();
        if (simKey === ver && phase === 'game') fn();
      },
    ],
  ]);
  $('modal').addEventListener(
    'close',
    () => {
      if (!accepted && ver === simKey) {
        paused = was;
        updateControls();
      }
    },
    { once: true }
  );
}
$('judge').onclick = () =>
  gameAction('手动结束本局', '本局记为平局，已发生的淘汰、战报和回放都会保留。', '确认判和', () => {
    g.endRound();
    finishRound();
  });
$('replay').onclick = () => {
  if (g.done) showReplay();
  else
    gameAction('重新开始本局', '本局进行中的动作会清空，之前已完成的比赛不变。', '重新开始', startRound);
};
$('track').onclick = async () => {
  try {
    if (!audioCtx) audioCtx = new AudioContext();
    await audioCtx.resume();
    sound = !sound;
    $('track').innerHTML = icon(sound ? 'sound' : 'mute') + (sound ? '音效开' : '静音');
    tone(700, 0.14);
  } catch {
    toast('当前浏览器无法启用音效');
  }
};
$('track').innerHTML = icon('mute') + '静音';
$('screen').onclick = async () => {
  try {
    if (!document.fullscreenElement) await document.documentElement.requestFullscreen();
    else await document.exitFullscreen();
  } catch {
    toast('请按 F11 切换全屏');
  }
};
document.addEventListener('fullscreenchange', () => {
  $('screen').innerHTML = icon('expand') + (document.fullscreenElement ? '退出全屏' : '全屏');
});
document.addEventListener('keydown', (e) => {
  if (
    !watching ||
    document.querySelector('dialog[open]') ||
    e.repeat ||
    e.altKey ||
    e.ctrlKey ||
    e.metaKey
  )
    return;
  if (e.code === 'Space') {
    e.preventDefault();
    togglePause();
  }
  if (e.code === 'KeyR') $('replay').click();
  if (e.code === 'KeyF') $('screen').click();
});
async function batch(game, version) {
  const replies = {};
  await Promise.all(
    game.tanks.map(async (t) => {
      if (!t.alive || t.freeze || !team[t.id].code.trim()) return;
      const key = activeKeys[t.id];
      try {
        const a = await pool.run(key, [game.snapshot(t)]);
        replies[t.id] = a[0];
      } catch (err) {
        if (simKey === version) runtimeFailure(t.id, err, version);
      }
    })
  );
  return replies;
}
async function advanceGame(version) {
  processing = true;
  try {
    while (accum >= 1 && !g.done && !paused && phase === 'game') {
      let actions;
      if (activeKeys.length) {
        actions = await batch(g, version);
        if (simKey !== version) return;
      }
      g.step(actions);
      accum -= 1;
    }
    if (g.done) await finishRound();
    else {
      render();
      persistTick();
    }
  } finally {
    if (simKey === version) processing = false;
  }
}
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.max(0, Math.min(0.12, (now - lastTime) / 1000));
  lastTime = now;
  if (!watching || paused || document.hidden || $('modal').open || $('mapDialog').open || busyIO) return;
  if (phase === 'break') {
    wait -= dt * Math.max(1, speed * 0.7);
    if (wait <= 0) startRound();
    return;
  }
  if (phase !== 'game') return;
  accum = Math.min(30, accum + dt * speed * HZ);
  if (!processing && accum >= 1) advanceGame(simKey);
}
