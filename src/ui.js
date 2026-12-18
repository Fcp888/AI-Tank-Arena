'use strict';
const $ = (id) => document.getElementById(id);
const paths = {
  grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  palette:
    'M12 3a9 9 0 1 0 0 18c2 0 2-2 1-3-2-3 1-4 3-4h2c6 0 3-11-6-11ZM7 10h.5M11 7h.5M16 9h.5M7 15h.5',
  more: 'M5 12h.1m6.9 0h.1m6.9 0h.1',
  box: 'M4 4h16v4H4zM5 8v12h14V8M10 12h4',
  help: 'M9.1 9a3 3 0 1 1 5.8 1c-.6 1.8-2.9 1.8-2.9 4M12 17h.01M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0',
  upload: 'M4 15v5h16v-5M12 16V3m-5 5 5-5 5 5',
  download: 'M4 15v5h16v-5M12 3v13m-5-5 5 5 5-5',
  plus: 'M5 12h14M12 5v14',
  minus: 'M5 12h14',
  x: 'M6 6l12 12M6 18 18 6',
  copy: 'M9 9h12v12H9zM15 6V3H3v12h3',
  check: 'M4 12l5 5L20 6',
  pencil: 'M4 16 16 4q1-1 2 0l2 2q1 1 0 2L8 20l-5 1zM14 6l4 4',
  folder: 'M3 18V5h6l2 3h10v3M3 19h16l3-8H6z',
  code: 'M7 6l-6 6 6 6m10-12 6 6-6 6M14 4 10 20',
  erase: 'M3 14 14 3l7 7-10 11H8zM8 9l7 7m-5 5h11',
  arrow: 'M4 12h16m-7-7 7 7-7 7',
  back: 'M20 12H4m7-7-7 7 7 7',
  shuffle: 'M3 6h3q2 0 4 3m4 6q2 3 4 3h3m-3-3 3 3-3 3M3 18h3q2 0 6-6t6-6h3m-3-3 3 3-3 3',
  scale: 'M12 3v18M6 21h12M3 6h18M6 7l-4 8q4 4 8 0zM18 7l-4 8q4 4 8 0z',
  play: 'M6 4v16l14-8z',
  pause: 'M6 4h4v16H6zM14 4h4v16h-4z',
  expand: 'M4 9V4h5M15 4h5v5M4 15v5h5m6 0h5v-5',
  replay: 'M4 4v6h6M4 10a8 8 0 1 1 1 8',
  cup: 'M6 3h12v6a6 6 0 0 1-12 0zM6 5H2q0 7 5 7m11-7h4q0 7-5 7M12 15v6m-4 0h8',
  pulse: 'M2 12h5l3-8 4 16 3-8h5',
  sound: 'M3 9h4l5-5v16l-5-5H3zM16 9q3 3 0 6m3-9q6 6 0 12',
  mute: 'M3 9h4l5-5v16l-5-5H3zM16 9l6 6m0-6-6 6',
  alert: 'M12 4 2 21h20zM12 10v4m0 3h.01',
};
function icon(k, sz = 17) {
  return (
    '<svg width="' +
    sz +
    '" height="' +
    sz +
    '" viewBox="0 0 24 24" fill="' +
    (['play', 'pause'].includes(k) ? 'currentColor' : 'none') +
    '" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' +
    paths[k] +
    '"/></svg>'
  );
}
document
  .querySelectorAll('[data-icon]')
  .forEach((el) => el.insertAdjacentHTML('afterbegin', icon(el.dataset.icon)));
function esc(t) {
  return String(t).replace(
    /[&<>"']/g,
    (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]
  );
}
const two = (n) => String(n).padStart(2, '0'),
  clock = (n) => two(Math.floor(n / 60)) + ':' + two(Math.floor(n % 60));
const PROMPT = $('prompt').textContent.trim(),
  pool = new BotPool(),
  KEY = 'tank-arena-local-1';
let toastId;
function toast(msg) {
  clearTimeout(toastId);
  $('toast').textContent = msg;
  $('toast').hidden = false;
  toastId = setTimeout(() => ($('toast').hidden = true), 2800);
}
function modal(title, html, actions = []) {
  $('modTitle').textContent = title;
  $('modContent').innerHTML = html;
  $('modActions').replaceChildren();
  for (const [label, fn] of actions) {
    const btn = document.createElement('button');
    btn.textContent = label;
    btn.onclick = () => {
      $('modal').close();
      fn();
    };
    $('modActions').append(btn);
  }
  if ($('modActions').lastChild) $('modActions').lastChild.className = 'primary';
  if (!$('modal').open) $('modal').showModal();
}
$('close').onclick = () => $('modal').close();
function copyFallback(text) {
  modal(
    '复制下面的文字',
    '<p>按 Ctrl + C 复制，再粘贴到模型对话里。</p><textarea id="copyText" readonly></textarea>',
    [['完成', () => {}]]
  );
  $('copyText').value = text;
  $('copyText').select();
}
async function copyText(text, notice) {
  try {
    await navigator.clipboard.writeText(text);
    toast(notice);
  } catch {
    let copied = false;
    const box = document.createElement('textarea');
    box.value = text;
    box.style.cssText = 'position:fixed;left:-3000px';
    document.body.append(box);
    box.select();
    try {
      copied = document.execCommand('copy');
    } catch {}
    box.remove();
    if (copied) toast(notice);
    else copyFallback(text);
  }
}
function matchPrompt() {
  if (!current) return PROMPT;
  const s = settings();
  return (
    PROMPT +
    '\n\n【本存档规则】' +
    team.length +
    ' 辆，共 ' +
    s.rounds +
    ' 局，每局' +
    (s.limit ? '上限 ' + s.limit + ' 秒' : '不限时') +
    '，初始耐久 ' +
    s.hp +
    '，' +
    (s.items ? '有道具' : '无道具') +
    '。地图为' +
    (s.deck.length ? s.deck.map((k) => venues[k].title).join('、') : '随机迷宫') +
    '。请仍按实时 s 判断地形和人数。'
  );
}
$('copy').onclick = () => copyText(matchPrompt(), '提示词已复制，发给参赛模型即可');
$('how').onclick = () =>
  modal(
    '第一次办比赛',
    [
      '<p><strong>1　新建或选择一个存档</strong><br>每个战局单独存档，最多 10 个。在备赛页，用左侧的加减号或输入数字选 2–32 辆。也可以先点“开始比赛”，看内置示例对战。</p>',
      '<p><strong>2　把同一份提示词分别发给模型</strong><br>每个模型单独开一个对话。请它返回代码，复制整段回复即可。这里不会调用任何模型 API。</p>',
      '<p><strong>3　每辆车粘贴一份回复</strong><br>选中坦克，填模型名称，粘贴回复。页面会提取代码并试跑。有问题点“复制报错”，发回原对话让模型修正。留空的位置会明示为示例选手。</p>',
      '<p><strong>4　开赛</strong><br>可以指定总局数、地图和时长。最后存活得 1 胜，到时多人存活或全灭记平。不限时对局没有自动超时，僵持时可以手动判和。总胜局相同看淘汰数，再相同则并列。空格暂停，F 全屏。</p>',
      '<p>每辆车同速、同冷却、同碰撞体。蓝盾抵消一次命中，雪花冻结对手，闪电发出反弹光束。要去掉道具影响可以关闭随机道具。</p>',
      '<p><strong>5　给每个模型反馈</strong><br>默认每局结束暂停。点“复制全场战报”，把同一份文字粘回各模型的原对话。点“更新策略”，把新版逐份粘回，再继续比赛。代号应保持不变。也可以从“历局战报”查看详细记录。</p>',
      '<p>点“历局战报”后可选择一局，再点“当局策略”找回当时的代码。更新策略时也能点“历局策略”。</p><p>在存档卡片的菜单里选“导出完整存档”，可以把代码、成绩、草稿和回放一起带走。“导出阵容”只保存代码和设置。只使用自己信任的代码，策略里不需要密钥。</p>',
    ].join(''),
    [['复制提示词', () => $('copy').click()]]
  );
async function download(name, value) {
  if (desktop) {
    try {
      const ok = await bridge('export', { name, data: JSON.stringify(value, null, 2) });
      if (ok) toast('文件已保存');
    } catch (e) {
      toast('导出失败　' + e.message);
    }
    return;
  }
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(value, null, 2)], { type: 'application/json' })
  );
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
const newPlayer = (i) => ({
  name: i < players.length ? players[i].name : '选手 ' + two(i + 1),
  demo: i % players.length,
  code: '',
  state: 'demo',
  error: '',
});
let editing = false,
  originalTeam = null,
  lastTape = null;
let team = [],
  selected = 0,
  testing = 0;
const nameOf = (i) => team[i].name.trim() || '选手 ' + two(i + 1);
let arenaPrefs = { deck: [], skin: 'porcelain', seed: 2026, maps: 4 };
function settings() {
  const rounds = Number($('rounds').value),
    seconds = Number($('seconds').value);
  return {
    ...arenaPrefs,
    rounds: Number.isSafeInteger(rounds) && rounds > 0 ? rounds : 1,
    limit: $('unlimited').checked
      ? 0
      : Number.isSafeInteger(seconds * HZ) && Number.isInteger(seconds) && seconds > 0
        ? seconds
        : 1,
    hp: +$('hp').value,
    items: $('items').checked,
    review: $('review').checked,
  };
}
function pack() {
  return { format: 'tank-arena-1', ...settings(), team: rosterData(team) };
}
function loadPack(data) {
  if (
    data?.format !== 'tank-arena-1' ||
    !Array.isArray(data.team) ||
    data.team.length < 2 ||
    data.team.length > MAX_BOTS
  )
    throw Error('请选择本页面导出的阵容 JSON。');
  const list = data.team.map((v, i) => {
    if (typeof v.code !== 'string' || v.code.length > 100000 || typeof v.name !== 'string')
      throw Error('选手资料格式有误。');
    const p = newPlayer(i);
    p.name = v.name.slice(0, 24);
    p.code = v.code;
    p.state = p.code ? 'draft' : 'demo';
    if (Number.isInteger(v.demo) && players[v.demo]) p.demo = v.demo;
    return p;
  });
  arenaPrefs = mapPrefs(data);
  $('rounds').value =
    Number.isSafeInteger(data.rounds) && data.rounds > 0
      ? data.rounds
      : list.length * (arenaPrefs.deck.length || arenaPrefs.maps);
  $('seconds').value = data.limit > 0 && Number.isSafeInteger(data.limit * HZ) ? data.limit : 180;
  $('unlimited').checked = data.limit === 0;
  $('seconds').disabled = $('unlimited').checked;
  if (data.limit == null) $('seconds').value = 60;
  $('hp').value = [1, 2, 3, 4, 6, 8].includes(data.hp) ? data.hp : 4;
  $('review').checked = data.review !== false;
  $('items').checked = !!data.items;
  team = list;
  selected = 0;
}

$('export').onclick = () => download('AI坦克阵容-' + team.length + '辆.json', pack());
$('import').onclick = () => $('teamFile').click();
$('teamFile').onchange = async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  e.target.value = '';
  const s = current;
  try {
    if (file.size > 16000000) throw Error('阵容文件过大。');
    const data = JSON.parse(await file.text());
    if (s !== current || editing || watching || busyIO) return;
    modal('导入参赛阵容', '将替换当前阵容和设置。导入后会在开赛前检查所有策略。', [
      ['取消', () => {}],
      [
        '导入',
        () => {
          try {
            loadPack(data);
            refresh();
            toast('阵容已导入');
          } catch (e) {
            toast(e.message);
          }
        },
      ],
    ]);
  } catch (err) {
    toast('导入失败，请选择导出的 JSON 文件。');
  }
};
function makeGame(round = 1) {
  const s = settings();
  return new Arena(
    s.seed,
    round,
    team.map((p) => players[p.demo]),
    s.items,
    s.hp,
    s.maps,
    s
  );
}
function preview() {
  const s = settings(),
    size = team.length,
    maps = s.deck.length || s.maps,
    cycle = size * maps;
  $('total').textContent = editing ? '已打 ' + history.length + ' 局' : '共 ' + s.rounds + ' 局';
  $('format').textContent =
    maps +
    ' 张地图 × ' +
    size +
    ' 辆车，' +
    cycle +
    ' 局轮换一遍。' +
    (s.rounds % cycle ? '本赛程含不完整轮换。' : '');
  if (editing)
    $('format').textContent = '保留已有成绩和规则，新策略从第 ' + (history.length + 1) + ' 局生效。';
  const game = makeGame(editing ? history.length + 1 : 1);
  paint($('preview'), game, [], true);
  $('mapCaption').textContent = game.mapTitle + ' · ' + skins[s.skin].name;
  const n = team.filter((t) => t.code.trim()).length;
  $('footL').textContent = '自定义策略 ' + n + ' 辆　/　示例策略 ' + (size - n) + ' 辆';
  $('footR').textContent = '360° 移动　·　同速 2 格/秒　·　发射间隔 ≥ 0.8 秒　·　每秒决策 60 次';
}
function roster() {
  const old = $('roster').scrollTop;
  $('count').value = team.length;
  $('minus').disabled = editing || team.length <= 2;
  $('plus').disabled = $('add').disabled = editing || team.length >= MAX_BOTS;
  $('roster').innerHTML = team
    .map((p, i) => {
      const labels = {
        ok: tagOf(p.code) || '已通过试跑',
        draft: '待检查',
        busy: '正在试跑…',
        bad: '需要修正',
        demo: '示例 · ' + players[p.demo].style,
      };
      return (
        '<div class="lineup ' +
        (i === selected ? 'on' : '') +
        '" style="--t:' +
        color(i) +
        '"><button class="pick" data-index="' +
        i +
        '" aria-pressed="' +
        (i === selected) +
        '"><canvas width="120" height="120"></canvas><div><strong>' +
        esc(nameOf(i)) +
        '</strong><small class="' +
        p.state +
        '">' +
        labels[p.state] +
        '</small></div></button><button class="remove" data-remove="' +
        i +
        '" aria-label="移除第 ' +
        (i + 1) +
        ' 辆" ' +
        (editing || team.length <= 2 ? 'disabled' : '') +
        '>' +
        icon('x', 16) +
        '</button></div>'
      );
    })
    .join('');
  $('roster')
    .querySelectorAll('canvas')
    .forEach((can, i) => portrait(can, i));
  $('roster').scrollTop = old;
}
function feedback() {
  const p = team[selected],
    f = $('feedback');
  const info = {
    demo: '留空将使用“' + players[p.demo].style + '”示例策略',
    busy: '正在检查代码和试跑…',
    ok:
      '试跑通过　·　' +
      (tagOf(p.code) ? '代号 ' + tagOf(p.code) : '缺少 BOT 代号，反馈时请注明选手编号'),
    bad: p.error,
    draft: '代码已保存，开赛前会自动检查',
  };
  f.className = p.state === 'ok' ? 'ok' : p.state === 'bad' ? 'error' : '';
  f.innerHTML =
    icon(p.state === 'bad' ? 'alert' : p.state === 'ok' ? 'check' : 'help', 15) +
    '<span>' +
    esc(info[p.state]) +
    '</span>';
  if (p.state === 'bad') {
    const fix = document.createElement('button');
    fix.textContent = '复制报错';
    fix.className = 'link';
    fix.onclick = () =>
      copyText(
        '你写的《AI 坦克乱斗》策略没有通过试跑。请遵循原提示词修好，返回完整的 function decide(s)，只输出 JavaScript。错误信息如下。\n' +
          p.error +
          '\n原代码如下。\n' +
          p.code,
        '已复制，粘回原模型对话即可'
      );
    f.append(fix);
  }
  $('check').disabled = p.state === 'busy';
  $('clear').disabled = !p.code;
}
function selectBot(i, focus = false) {
  selected = clamp(i, 0, team.length - 1);
  const p = team[selected];
  $('name').value = p.name;
  $('code').value = p.code;
  $('number').textContent = '#' + two(selected + 1);
  $('number').style.setProperty('--t', color(selected));
  portrait($('avatar'), selected);
  $('name').style.width =
    clamp(
      [...p.name].reduce((v, x) => v + (x.charCodeAt(0) > 255 ? 2 : 1), 1),
      5,
      21
    ) + 'ch';
  roster();
  feedback();
  const el = $('roster').children[selected],
    list = $('roster');
  const r = el.getBoundingClientRect(),
    a = list.getBoundingClientRect();
  if (r.bottom > a.bottom) list.scrollTop += r.bottom - a.bottom + 2;
  if (r.top < a.top) list.scrollTop -= a.top - r.top + 2;
  if (focus) {
    $('name').focus();
    $('name').select();
  }
}
function refresh() {
  selectBot(selected);
  preview();
  save();
}
$('roster').onclick = (e) => {
  const btn = e.target.closest('button');
  if (!btn) return;
  if (btn.dataset.index !== undefined) selectBot(+btn.dataset.index);
  if (btn.dataset.remove !== undefined) removeOne(+btn.dataset.remove);
};
function confirmCut(removed, action) {
  if (removed.some((t) => t.code.trim())) {
    modal(
      '移除参赛坦克',
      '将移除 ' + removed.length + ' 辆坦克，其中包含自定义代码。可先导出阵容留存。',
      [
        ['取消', () => {}],
        ['确认移除', action],
      ]
    );
  } else action();
}
function removeOne(i) {
  if (editing) return;
  if (team.length <= 2) return;
  confirmCut([team[i]], () => {
    team.splice(i, 1);
    if (i < selected) selected--;
    refresh();
  });
}
function resizeTeam(n) {
  if (editing) return;
  const old = team.length;
  n = clamp(Math.floor(n || old), 2, MAX_BOTS);
  $('count').value = old;
  if (n < old)
    confirmCut(team.slice(n), () => {
      team.length = n;
      refresh();
    });
  else if (n > old) {
    while (team.length < n) team.push(newPlayer(team.length));
    if (n === old + 1) selected = old;
    refresh();
  }
}
$('plus').onclick = $('add').onclick = () => resizeTeam(team.length + 1);
$('minus').onclick = () => resizeTeam(team.length - 1);
$('count').onchange = (e) => resizeTeam(+e.target.value);
$('count').onkeydown = (e) => {
  if (e.key === 'Enter') e.target.blur();
};
$('next').onclick = () => selectBot((selected + 1) % team.length, true);
$('name').oninput = (e) => {
  team[selected].name = e.target.value;
  $('name').style.width = clamp(e.target.value.length * 2 + 1, 6, 21) + 'ch';
  roster();
  save();
};
document.querySelector('.nameWrap i').onclick = () => {
  $('name').focus();
  $('name').select();
};
$('name').onkeydown = (e) => {
  if (e.key === 'Enter') $('code').focus();
};
for (const id of ['rounds', 'seconds', 'unlimited', 'items', 'hp', 'review']) {
  const el = $(id);
  el.addEventListener('input', () => {
    $('seconds').disabled = $('unlimited').checked || editing;
    if ((id === 'rounds' || id === 'seconds') && !el.validity.valid) return;
    preview();
    save();
  });
  el.addEventListener('change', () => {
    if (id === 'rounds' || id === 'seconds')
      el.value = Math.max(
        1,
        Math.min(Math.floor(+el.value || 1), Math.floor(Number.MAX_SAFE_INTEGER / HZ))
      );
    preview();
    save();
  });
}
$('showExample').onclick = () => {
  const p = players[team[selected].demo],
    source = p.decide.toString().replace(/^decide/, 'function decide');
  modal(
    '示例 · ' + p.style,
    '<p>这是内置选手的决策代码。可以直接把同一份参赛提示词发给其他模型，由它们各写一份。</p><textarea readonly id="demoSource"></textarea>',
    [['复制示例', () => copyText(source, '示例已复制')]]
  );
  $('demoSource').value = source;
};
