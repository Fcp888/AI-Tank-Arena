'use strict';
let current = null,
  latestRecord = null,
  restoring = false,
  busyIO = false,
  resumeNeeded = false;
let saveTimer = 0,
  lastCheck = 0;
const stageWords = {
  lobby: '备赛中',
  game: '对战暂停',
  review: '等待复盘',
  edit: '策略草稿',
  fix: '待修正',
  over: '已完赛',
};
const rosterData = (list) => list.map(({ name, demo, code }) => ({ name, demo, code }));
function createSession(head) {
  return {
    slot: head.slot,
    title: head.title,
    revision: head.revision || '',
    created: head.created || Date.now(),
    writer: nonce(),
    draftNo: 0,
    completed: head.history?.length || 0,
    frames: head.live || 0,
    error: null,
    chain: Promise.resolve(true),
    stamp: 0,
  };
}
function saveState() {
  if (editing) return phase === 'fix' ? 'fix' : 'edit';
  if (!watching) return 'lobby';
  if (phase === 'failed') return 'fix';
  if (phase === 'over') return 'over';
  if (g?.done) return 'review';
  return 'game';
}
function noteStatus(message, warn = false) {
  for (const target of [$('saved'), $('saveLabel')]) {
    target.textContent = message;
    target.classList.toggle('bad', warn);
  }
}
function snapshotHead() {
  const stage = saveState();
  return {
    version: 2,
    slot: current.slot,
    title: current.title,
    created: current.created,
    updated: Date.now(),
    writer: current.writer,
    draftNo: current.draftNo,
    stage,
    config: pack(),
    history: history.slice(),
    live: stage === 'game' ? g.frame : 0,
    original:
      stage === 'edit' || stage === 'fix'
        ? rosterData(phase === 'failed' ? team : originalTeam || team)
        : null,
    selected,
    speed,
    error: stage === 'fix' ? team.map((t) => t.error || '') : null,
  };
}
// A tab may disappear before its last asynchronous IndexedDB request has committed.
// Keep the editor fields synchronously until that revision is durable. Never merge rounds.
const draftKey = (slot) => 'tank-arena-editor-v2/' + slot;
function rememberDraft() {
  if (desktop || watching || !current || restoring || current.error) return;
  const { slot, revision, writer, created } = current;
  const draftNo = ++current.draftNo;
  try {
    const data = {
      slot,
      revision,
      writer,
      draftNo,
      created,
      stage: saveState(),
      selected,
      config: pack(),
    };
    localStorage.setItem(draftKey(slot), JSON.stringify(data));
  } catch {} // Private mode or a full browser quota. The primary IndexedDB write still runs.
}
function clearDraft(s, number) {
  if (desktop) return;
  try {
    const key = draftKey(s.slot),
      j = JSON.parse(localStorage.getItem(key));
    if (j && j.writer === s.writer && j.draftNo <= number) localStorage.removeItem(key);
  } catch {}
}
function recoverDraft(head) {
  if (desktop || head.broken) return head;
  try {
    const j = JSON.parse(localStorage.getItem(draftKey(head.slot)));
    if (
      !j ||
      j.slot !== head.slot ||
      j.created !== head.created ||
      !(head.revision === j.revision || (head.writer === j.writer && head.draftNo < j.draftNo))
    )
      return head;
    if (!['lobby', 'edit', 'fix'].includes(j.stage)) return head;
    if (j.stage !== head.stage && !(j.stage === 'edit' && head.stage === 'review')) return head;
    const c = j.config,
      count = c.team.length;
    const team = verifiedRoster(c.team, count);
    if (!Number.isInteger(j.selected) || j.selected < 0 || j.selected >= count) return head;
    if (j.stage !== 'lobby' && count !== head.config.team.length) return head;
    const config =
      j.stage === 'lobby' ? c : { ...head.config, team, skin: mapPrefs(c).skin, review: !!c.review };
    return {
      ...head,
      stage: j.stage,
      selected: j.selected,
      config,
      original: head.original || (j.stage === 'edit' ? head.config.team : null),
      recovered: true,
    };
  } catch {
    return head;
  }
}
function save() {
  if (!current || restoring) return;
  rememberDraft();
  clearTimeout(saveTimer);
  noteStatus('正在保存…');
  saveTimer = setTimeout(() => flushSave(), 135);
}
function flushSave() {
  clearTimeout(saveTimer);
  saveTimer = 0;
  const s = current;
  if (!s || restoring) return Promise.resolve(true);
  const stamp = ++s.stamp,
    head = snapshotHead(),
    completed = head.history.length;
  const record = latestRecord,
    tape = g?.tape,
    round = g?.round;
  const savedRoster = record?.roster;
  noteStatus('正在保存…');
  s.chain = s.chain
    .then(async () => {
      const writes = {};
      const finished = completed > s.completed;
      const live = head.stage === 'game',
        frames = finished ? record.frames : head.live;
      let purge = null;
      if (finished || live) {
        const restart = frames < s.frames || (live && frames === 0);
        if (restart) purge = roundPath(round);
        if (finished || frames !== s.frames) {
          for (let i = restart ? 0 : Math.floor(s.frames / CHUNK); i < Math.ceil(frames / CHUNK); i++) {
            writes[tapeKey(round, i)] = await zipBytes(
              encodeTape(tape, i * CHUNK, Math.min(frames, (i + 1) * CHUNK))
            );
          }
        }
        if (finished) {
          if (record.round !== completed || completed !== s.completed + 1 || round !== completed)
            throw Error('局次不一致，已暂停写入。');
          const { roster, ...publicData } = record;
          writes[logKey(round)] = await zipJSON({ record: publicData, roster: savedRoster });
        }
      } else if (head.stage === 'fix' && s.frames) purge = roundPath(completed + 1);
      s.revision = await commitHead(head, s.revision, writes, purge);
      s.frames = head.live;
      s.completed = completed;
      s.error = null;
      clearDraft(s, head.draftNo);
      lastCheck = performance.now();
      if (current === s && s.stamp === stamp && !saveTimer) noteStatus('已自动保存');
      return true;
    })
    .catch((e) => {
      s.error = e.message || String(e);
      if (s === current) {
        paused = true;
        if (watching) updateControls();
        noteStatus('未保存 · 点此重试', true);
        toast('保存失败　' + s.error);
      }
      return false;
    });
  return s.chain;
}
async function stabilize() {
  paused = true;
  while (processing || busy || restoring) await new Promise((resolve) => setTimeout(resolve, 10));
  return flushSave();
}
function showSaveIssue() {
  const discard = () => {
    modal('放弃未保存的更改？', '已写入磁盘的进度会保留，最近未保存的操作会丢失。', [
      ['取消', () => {}],
      ['放弃更改并返回', () => goHome(true)],
    ]);
  };
  modal(
    '存档暂时无法写入',
    '<p>' +
      esc(current?.error || '请检查磁盘空间。') +
      '</p><p>为避免自动覆盖，比赛已暂停。可以先单独导出当前阵容。</p>',
    [
      ['导出阵容', () => $('export').click()],
      ['放弃更改', discard],
      [
        '重试保存',
        async () => {
          if (!(await flushSave())) showSaveIssue();
        },
      ],
    ]
  );
}
$('saveLabel').onclick = () => (current?.error ? showSaveIssue() : flushSave());
$('saved').onclick = $('saveLabel').onclick;
async function closeDesktop() {
  try {
    const ok = await stabilize();
    if (!ok) showSaveIssue();
    chrome.webview.postMessage({ op: 'closed', ok });
  } catch (e) {
    chrome.webview.postMessage({ op: 'closed', ok: false });
  }
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden && current && !restoring && !busy) flushSave();
});
window.addEventListener('pagehide', () => {
  if (current && !restoring && !busy) flushSave();
});
function persistTick() {
  if (current && !restoring && phase === 'game' && performance.now() - lastCheck > 1800) {
    lastCheck = performance.now();
    flushSave();
  }
}
function summaryOf(r) {
  const { round, map, rotation, seconds, winner, winnerName, kills, frames, reason } = r;
  return { round, map, rotation, seconds, winner, winnerName, kills, frames, reason };
}
function sessionRecord(world, participants = team) {
  const winner = world.winner;
  return {
    round: world.round,
    map: world.mapNo,
    mapName: world.mapTitle,
    rotation: world.rotation + 1,
    seconds: short(world.time),
    winner,
    reason: world.reason,
    frames: world.frame,
    limit: world.limit,
    skin: world.skin,
    winnerName: winner < 0 ? '平局' : participants[winner].name.trim() || '选手 ' + two(winner + 1),
    slots: world.tanks.map((t) => t.slot + 1),
    kills: world.tanks.map((t) => t.kills),
    events: world.events,
    ...details(world, participants),
    roster: rosterData(participants),
  };
}
function hydrate(world, tape, reason) {
  for (const frame of tape) {
    if (world.done) throw Error('回放比原局更长。');
    world.step({}, frame);
  }
  if (reason === 'manual') world.endRound();
  world.tape = tape;
  return world;
}
async function loadLatest(head) {
  if (!history.length) return;
  const last = history.at(-1);
  latestRecord = await readRecord(last.round);
  if (head.stage === 'game') return;
  lastTape = await readTape(head.slot, last.round, last.frames, team.length);
  g = hydrate(makeGame(last.round), lastTape, last.reason);
  if (!g.done || g.winner !== last.winner) throw Error('存档回放与赛果不匹配。');
}
async function enterSlot(head) {
  if (busyIO || current) return;
  busyIO = true;
  restoring = true;
  try {
    $('home').inert = true;
    if (head.broken) throw Error('存档头损坏，请从备份导入。');
    head = recoverDraft(head);
    current = createSession(head);
    $('slotName').textContent = two(head.slot) + '　' + head.title;
    $('slotName').title = head.title;
    $('home').hidden = $('homeNav').hidden = true;
    $('sessionBar').hidden = false;
    document.body.classList.remove('at-home');
    loadPack(head.config);
    history = head.history;
    g = null;
    latestRecord = lastTape = originalTeam = null;
    selected = clamp(head.selected || 0, 0, team.length - 1);
    setSpeed(head.speed || 1);
    watching = false;
    paused = true;
    resumeNeeded = false;
    phase = head.stage;
    await loadLatest(head);
    if (['lobby', 'edit', 'fix'].includes(phase)) {
      originalTeam =
        head.original?.map((p, i) => ({
          ...newPlayer(i),
          ...p,
          state: p.code.trim() ? 'draft' : 'demo',
        })) || null;
      if (phase === 'fix') {
        team.forEach((t, i) => {
          if (head.error?.[i]) {
            t.state = 'bad';
            t.error = head.error[i];
          }
        });
      }
      showSetup(phase !== 'lobby');
    } else {
      if (phase === 'game') {
        const next = history.length + 1;
        const tape = await readTape(head.slot, next, head.live, team.length);
        g = hydrate(makeGame(next), tape);
        if (g.done) throw Error('未完成局的状态异常。');
        resumeNeeded = true;
      }
      showMatch();
      seen = g.events.length;
      wait = 0;
      accum = 0;
      $('curtain').hidden = true;
      render(true);
      updateControls();
      if (g.done) showResult();
    }
    noteStatus('已自动保存');
    lastCheck = performance.now();
    if (head.recovered) {
      restoring = false;
      save();
      toast('已找回上次关闭前的编辑内容');
    }
    window.scrollTo(0, 0);
  } catch (e) {
    current = null;
    await displayHall();
    modal('读取存档失败', '<p>' + esc(e.message) + '</p><p>原存档未被修改。</p>');
  } finally {
    $('home').inert = false;
    restoring = false;
    busyIO = false;
  }
}
async function goHome(discard = false) {
  if (busyIO || restoring || busy || !current) return;
  busyIO = true;
  try {
    document.querySelector('.shell').inert = true;
    if (!discard && !(await stabilize())) {
      showSaveIssue();
      return;
    }
    clearTimeout(saveTimer);
    if (discard) clearDraft(current, Infinity);
    stopWorkers();
    current = null;
    resumeNeeded = false;
    latestRecord = lastTape = originalTeam = g = null;
    history = [];
    team = [];
    phase = 'hall';
    paused = true;
    watching = editing = false;
    await displayHall();
  } finally {
    busyIO = false;
    document.querySelector('.shell').inert = false;
  }
}
$('homeBtn').onclick = () => goHome();
