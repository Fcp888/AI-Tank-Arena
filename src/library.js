'use strict';
let library = [],
  highlight = 0,
  legacy = null;
const firstFree = () => library.findIndex((x) => !x) + 1;
const isTitle = (t) => typeof t === 'string' && t.trim().length && t.length <= 42;
const stageOf = (h) => stageWords[h.stage] || '待查看';
const defaultPack = () => ({
  format: 'tank-arena-1',
  seed: 2026,
  maps: 4,
  skin: 'porcelain',
  deck: [],
  limit: 180,
  rounds: 16,
  hp: 4,
  items: true,
  review: true,
  team: rosterData(Array.from({ length: 4 }, (_, i) => newPlayer(i))),
});
function blankHead(slot, title, config = defaultPack()) {
  const now = Date.now();
  return {
    version: 2,
    slot,
    title,
    created: now,
    updated: now,
    stage: 'lobby',
    config,
    history: [],
    live: 0,
    selected: 0,
    speed: 1,
  };
}
function leaderOf(head) {
  const wins = head.config.team.map(() => 0),
    kills = wins.slice();
  for (const r of head.history) {
    if (r.winner >= 0) wins[r.winner]++;
    r.kills.forEach((n, i) => (kills[i] += n));
  }
  const best = Math.max(...wins),
    ids = wins.map((w, i) => (w === best ? i : -1)).filter((i) => i >= 0);
  ids.sort((a, b) => kills[b] - kills[a]);
  const i = ids[0],
    others = ids.filter((k) => kills[k] === kills[i]).length - 1;
  return (
    (head.config.team[i].name.trim() || '选手 ' + two(i + 1)) +
    (others ? ' 等 ' + (others + 1) + ' 名并列' : '') +
    ' · ' +
    best +
    ' 胜'
  );
}
function headline(h) {
  if (h.stage === 'game')
    return '第 ' + (h.history.length + 1) + ' 局 · ' + clock(h.live / HZ) + ' 暂停';
  if (h.stage === 'edit') return '第 ' + (h.history.length + 1) + ' 局 · 正在更新策略';
  if (h.history.length) return (h.stage === 'over' ? '冠军 ' : '领先 ') + leaderOf(h);
  return h.config.team.length + ' 辆坦克 · ' + (h.config.limit ? h.config.limit + ' 秒/局' : '不限时');
}
function timeStamp(ms) {
  const d = new Date(ms);
  return (
    (d.getFullYear() === new Date().getFullYear() ? '' : d.getFullYear() + '/') +
    two(d.getMonth() + 1) +
    '/' +
    two(d.getDate()) +
    ' ' +
    two(d.getHours()) +
    ':' +
    two(d.getMinutes())
  );
}
async function displayHall() {
  phase = 'hall';
  paused = true;
  watching = false;
  document.body.classList.remove('match');
  document.body.classList.add('at-home');
  $('sessionBar').hidden =
    $('setup').hidden =
    $('watch').hidden =
    $('setupNav').hidden =
    $('watchNav').hidden =
    $('editNav').hidden =
      true;
  $('home').hidden = $('homeNav').hidden = false;
  $('footL').textContent = 'AI Tank Arena  ·  1.0.0';
  $('footR').textContent = '每个存档独立保存阵容、策略、比赛进度和历局回放';
  $('stageLabel').textContent = '存档大厅';
  document.title = 'AI 坦克乱斗 · 存档大厅';
  $('storageType').innerHTML =
    icon('box', 16) + (desktop ? '本机存档 · SQLite' : '本浏览器存档 · 建议定期备份');
  try {
    library = await allHeads();
    const valid = library.filter((h) => h && !h.broken).sort((a, b) => b.updated - a.updated);
    const recent = valid[0],
      free = firstFree();
    highlight = recent?.slot || 0;
    garage(highlight || 1);
    $('heroCaption').textContent = recent ? '最近游玩　/　存档 ' + two(highlight) : 'AI  TANK  ARENA';
    $('heroTitle').textContent = recent ? recent.title : '组建你的 AI 联赛';
    $('heroTitle').title = recent?.title || '';
    $('heroSubtitle').textContent = recent
      ? '已完成 ' + recent.history.length + ' / ' + recent.config.rounds + ' 局　·　' + headline(recent)
      : '给每个模型一辆坦克，让它们在同一张地图上过招。';
    const btn = $('primaryAction'),
      next = $('secondaryAction');
    btn.innerHTML =
      icon(recent ? 'play' : 'plus', 19) +
      (recent
        ? recent.stage === 'over'
          ? '查看赛果'
          : recent.stage === 'lobby'
            ? '继续备赛'
            : '继续战局'
        : '开始新战局');
    btn.disabled = false;
    btn.onclick = () => (recent ? enterSlot(recent) : newGame(free));
    next.hidden = !recent && !legacy;
    next.disabled = recent && !free;
    next.innerHTML = icon(recent ? 'plus' : 'folder') + (recent ? '开始新战局' : '沿用旧版阵容');
    next.onclick = () => newGame(free, recent ? null : legacy);
    $('capacity').textContent = library.filter(Boolean).length + ' / 10';
    $('importSave').disabled = !free;
    $('saves').innerHTML = library
      .map((h, i) => {
        const n = i + 1;
        if (!h)
          return (
            '<button class="emptySave" data-new="' +
            n +
            '" aria-label="在存档 ' +
            n +
            ' 开始新战局"><span>' +
            two(n) +
            '</span>' +
            icon('plus', 23) +
            '<small>空存档</small></button>'
          );
        if (h.broken) return '<div class="saveCard"><p>存档 ' + two(n) + ' 暂时无法读取</p></div>';
        const progress = h.history.length / h.config.rounds;
        return (
          '<article class="saveCard ' +
          (highlight === n ? 'recent' : '') +
          '"><button data-slot="' +
          n +
          '" class="openSave"><div class="slotTop"><b>' +
          two(n) +
          '</b><span class="' +
          h.stage +
          '">' +
          stageOf(h) +
          '</span></div><strong>' +
          esc(h.title) +
          '</strong><div class="saveMini">' +
          esc(headline(h)) +
          '</div><div class="progress"><i style="width:' +
          Math.min(100, 100 * progress) +
          '%"></i></div><div class="slotBottom"><span>' +
          h.history.length +
          ' / ' +
          h.config.rounds +
          ' 局</span><time>' +
          timeStamp(h.updated) +
          '</time></div></button><button class="manage" data-manage="' +
          n +
          '" aria-label="管理存档 ' +
          n +
          '" title="管理与备份">' +
          icon('more', 21) +
          '</button></article>'
        );
      })
      .join('');
    if (!free) $('footR').textContent = '10 个存档已满。可先备份，再从存档菜单里移除一个。';
    window.scrollTo(0, 0);
  } catch (e) {
    $('heroTitle').textContent = '无法读取存档';
    $('heroSubtitle').textContent = e.message;
    $('primaryAction').disabled = false;
    $('primaryAction').textContent = '重试';
    $('primaryAction').onclick = displayHall;
    $('secondaryAction').hidden = true;
    $('saves').replaceChildren();
    $('importSave').disabled = true;
  }
}
function titleDialog(label, value, action, fn) {
  modal(
    label,
    '<label for="saveName">战局名称</label><input id="saveName" maxlength="42" autocomplete="off"><p id="nameHint">每个战局自动保存，切换存档不影响其他比赛。</p>',
    [
      ['取消', () => {}],
      [action, () => fn($('saveName').value.trim() || value)],
    ]
  );
  const input = $('saveName');
  input.value = value;
  input.focus();
  input.select();
  input.onkeydown = (e) => {
    if (e.key === 'Enter' && !e.isComposing) {
      e.preventDefault();
      $('modActions').lastChild.click();
    }
  };
}
async function libraryTask(fn) {
  if (busyIO || current) return;
  busyIO = true;
  $('home').inert = $('homeNav').inert = true;
  let enter;
  try {
    enter = await fn();
    await displayHall();
  } catch (e) {
    await displayHall();
    modal('操作没有完成', '<p>' + esc(e.message) + '</p><p>没有覆盖其他存档。</p>');
  } finally {
    busyIO = false;
    $('home').inert = $('homeNav').inert = false;
  }
  if (enter) await enterSlot(enter);
}
function newGame(slot = firstFree(), config = null) {
  if (!slot || library[slot - 1]) {
    toast('没有空存档，请先备份并移除一个旧存档。');
    return;
  }
  titleDialog('开始新战局', '联赛 ' + two(slot), '创建并备赛', (title) =>
    libraryTask(async () => {
      const head = blankHead(slot, title, config || defaultPack());
      head.revision = await commitHead(head);
      return head;
    })
  );
}
function manageSave(h) {
  const opts = [
    [
      '重命名',
      'pencil',
      () =>
        titleDialog('重命名战局', h.title, '保存名称', (title) =>
          libraryTask(async () => {
            await commitHead({ ...h, title }, h.revision);
          })
        ),
    ],
    ['导出完整存档', 'download', () => exportArchive(h)],
    ['复制阵容到新战局', 'plus', () => newGame(firstFree(), h.config)],
    [
      '删除此存档',
      'erase',
      () =>
        modal(
          '删除「' + h.title + '」？',
          '<p>此存档的阵容、代码、战果和回放将一起删除。其他存档不会受到影响。</p>',
          [
            ['取消', () => {}],
            ['先导出备份', () => exportArchive(h)],
            ['确认删除', () => libraryTask(() => dropSave(h))],
          ]
        ),
    ],
  ];
  modal(
    '存档 ' + two(h.slot) + '　' + h.title,
    '<div class="saveActions">' +
      opts
        .map(
          ([text, k], i) =>
            '<button data-option="' +
            i +
            '" ' +
            (i === 2 && !firstFree() ? 'disabled' : '') +
            '>' +
            icon(k) +
            text +
            '</button>'
        )
        .join('') +
      '</div><p>完整备份包含模型代码和历史战报，请妥善保管。</p>'
  );
  document.querySelectorAll('.saveActions button').forEach(
    (btn) =>
      (btn.onclick = () => {
        $('modal').close();
        opts[+btn.dataset.option][2]();
      })
  );
}
$('saves').onclick = (e) => {
  const el = e.target.closest('button');
  if (!el) return;
  const d = el.dataset;
  if (d.slot) enterSlot(library[d.slot - 1]);
  else if (d.new) newGame(+d.new);
  else if (d.manage) manageSave(library[d.manage - 1]);
};
$('homeHelp').onclick = () => $('how').click();
$('importSave').onclick = () => $('archiveInput').click();
function keysFor(h) {
  const keys = [];
  for (const r of h.history) keys.push(logKey(r.round), ...tapeKeys(r.round, r.frames));
  if (h.live) keys.push(...tapeKeys(h.history.length + 1, h.live));
  return keys;
}
async function exportArchive(h) {
  await libraryTask(async () => {
    const keys = keysFor(h),
      data = await fetchParts(h.slot, keys);
    if ((await allHeads())[h.slot - 1]?.revision !== h.revision) throw Error(conflictMessage);
    await download(
      'AI-Tank-' + two(h.slot) + '-' + h.title.replace(/[\\/:*?"<>|]/g, '_') + '.arena.json',
      { format: FILE_FORMAT, head: h, files: Object.fromEntries(keys.map((k, i) => [k, data[i]])) }
    );
  });
}
function verifiedRoster(data, count) {
  if (!Array.isArray(data) || data.length !== count || count < 2 || count > MAX_BOTS)
    throw Error('选手数量无效。');
  return data.map((p) => {
    if (
      typeof p.name !== 'string' ||
      typeof p.code !== 'string' ||
      p.name.length > 24 ||
      p.code.length > 100000 ||
      !Number.isInteger(p.demo) ||
      !players[p.demo]
    )
      throw Error('选手内容无效。');
    return { name: p.name, demo: p.demo, code: p.code };
  });
}
async function importArchive(file, slot) {
  const data = JSON.parse(await file.text()),
    h = data?.head,
    files = data?.files;
  const fail = () => {
    throw Error('存档不完整或版本不兼容，请选择“导出完整存档”生成的文件。');
  };
  if (
    data?.format !== FILE_FORMAT ||
    !files ||
    h?.version !== 2 ||
    !Array.isArray(h.history) ||
    !isTitle(h.title) ||
    !Object.hasOwn(stageWords, h.stage)
  )
    fail();
  const config = h.config,
    count = config.team.length;
  if (
    !Number.isSafeInteger(config.rounds) ||
    config.rounds < 1 ||
    h.history.length > config.rounds ||
    !Number.isSafeInteger(config.limit * HZ) ||
    !Number.isInteger(config.limit) ||
    config.limit < 0 ||
    ![1, 2, 3, 4, 6, 8].includes(config.hp)
  )
    fail();
  if (h.original) h.original = verifiedRoster(h.original, count);
  if (['edit', 'fix'].includes(h.stage) && !h.original) fail();
  h.config = {
    ...mapPrefs(config),
    format: 'tank-arena-1',
    rounds: config.rounds,
    limit: config.limit,
    hp: config.hp,
    items: !!config.items,
    review: !!config.review,
    team: verifiedRoster(config.team, count),
  };
  if (!Number.isInteger(h.selected) || h.selected < 0 || h.selected >= count) h.selected = 0;
  if (![0.5, 1, 2, 3].includes(h.speed)) h.speed = 1;
  if (!Number.isSafeInteger(h.live) || h.live < 0 || (h.stage !== 'game' && h.live)) fail();
  if (
    (h.stage === 'over') !== (h.history.length === config.rounds) ||
    (['edit', 'review'].includes(h.stage) && !h.history.length) ||
    (h.stage === 'lobby' && h.history.length)
  )
    fail();
  const safe = blankHead(slot, h.title, h.config),
    writes = {};
  Object.assign(safe, {
    original: h.original || null,
    selected: h.selected,
    speed: h.speed,
    stage: h.stage,
    live: h.live,
  });
  if (h.stage === 'fix' && Array.isArray(h.error))
    safe.error = h.error
      .slice(0, count)
      .map((msg) => (typeof msg === 'string' ? msg.slice(0, 400) : ''));
  // Imported code never runs in the importer. Derive scores again from the validated action stream.
  for (let i = 0; i < h.history.length + (h.stage === 'game' ? 1 : 0); i++) {
    const n = i + 1,
      finished = i < h.history.length,
      frames = finished ? h.history[i].frames : h.live;
    if (
      !Number.isSafeInteger(frames) ||
      frames < 0 ||
      Math.ceil(frames / CHUNK) > Object.keys(files).length
    )
      fail();
    const tape = [];
    for (const [j, key] of tapeKeys(n, frames).entries()) {
      const rows = await decodeTape(files[key], Math.min(CHUNK, frames - j * CHUNK), count);
      tape.push(...rows);
      writes[key] = files[key];
    }
    const body = finished ? await unzipJSON(files[logKey(n)]) : null;
    const participants = finished ? verifiedRoster(body.roster, count) : safe.config.team;
    const world = new Arena(
      h.config.seed,
      n,
      participants.map((p) => players[p.demo]),
      config.items,
      config.hp,
      h.config.maps,
      h.config
    );
    if (Object.hasOwn(skins, body?.record?.skin)) world.skin = body.record.skin;
    hydrate(world, tape, body?.record?.reason);
    if (finished !== world.done) fail();
    if (finished) {
      const r = sessionRecord(world, participants);
      if (r.winner !== h.history[i].winner) fail();
      safe.history.push(summaryOf(r));
      const { roster, ...record } = r;
      writes[logKey(n)] = await zipJSON({ record, roster });
    }
    await delayPaint();
  }
  safe.revision = await commitHead(safe, '', writes);
  toast('已导入到存档 ' + two(slot));
}
$('archiveInput').onchange = (e) => {
  const file = e.target.files[0],
    slot = firstFree();
  e.target.value = '';
  if (file && slot) libraryTask(() => importArchive(file, slot));
};
async function boot() {
  try {
    const data = JSON.parse(localStorage.getItem(KEY));
    if (data?.format === 'tank-arena-1') {
      loadPack(data);
      legacy = pack();
      team = [];
    }
  } catch {}
  await displayHall();
  requestAnimationFrame(loop);
}
boot();
