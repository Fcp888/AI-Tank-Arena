'use strict';
const skins = {
  porcelain: {
    name: '白瓷',
    base: '#f3f2eb',
    tile: '#192b430b',
    dot: '#46567030',
    wall: '#293145',
    edge: '#445269',
    muted: '#25334c19',
    accent: '#8c9bb2',
  },
  arctic: {
    name: '极地',
    base: '#d8eaf4',
    tile: '#f1fbff88',
    dot: '#22548840',
    wall: '#23547e',
    edge: '#5589b0',
    muted: '#2978ac30',
    accent: '#6cbcef',
  },
  amber: {
    name: '黄沙',
    base: '#f1d7a3',
    tile: '#fff1c42a',
    dot: '#8e592634',
    wall: '#673e2a',
    edge: '#96572d',
    muted: '#93563430',
    accent: '#e8a649',
  },
  moss: {
    name: '松林',
    base: '#cee2bf',
    tile: '#447c4414',
    dot: '#28623440',
    wall: '#244c43',
    edge: '#47806a',
    muted: '#1b5d4334',
    accent: '#68c891',
  },
  neon: {
    name: '霓虹',
    base: '#111d30',
    tile: '#3d77bb15',
    dot: '#4b94bf60',
    wall: '#3874a5',
    edge: '#81def9',
    muted: '#71bcff30',
    accent: '#88dafa',
    night: true,
  },
  lilac: {
    name: '星云',
    base: '#241f36',
    tile: '#8869be13',
    dot: '#b9a2e756',
    wall: '#775caa',
    edge: '#c4a9ff',
    muted: '#bb96ec35',
    accent: '#c5a0ff',
    night: true,
  },
};
function mapPrefs(data) {
  return {
    deck: Array.isArray(data.deck)
      ? [...new Set(data.deck.filter((id) => typeof id === 'string' && Object.hasOwn(venues, id)))]
      : [],
    maps: [1, 2, 4, 8, 16].includes(data.maps) ? data.maps : 4,
    seed: clamp(parseInt(data.seed) || 2026, 1, 99999999),
    skin: Object.hasOwn(skins, data.skin) ? data.skin : 'porcelain',
  };
}
let choice, showing, chooseFixed, onlyStyle, priorPause;
const makePreview = (opt, n = 1) =>
  new Arena(
    opt.seed,
    n,
    team.map((p) => players[p.demo]),
    $('items').checked,
    +$('hp').value,
    opt.maps,
    opt
  );
function setMapDialog() {
  $('mapDialog').classList.toggle('styleOnly', onlyStyle);
  $('fixedMode').classList.toggle('active', chooseFixed);
  $('randomMode').classList.toggle('active', !chooseFixed);
  $('mapCards').hidden = !chooseFixed;
  $('randomParams').hidden = chooseFixed;
  $('mapCards').innerHTML = Object.entries(venues)
    .map(([key, v]) => {
      const order = choice.deck.indexOf(key);
      return (
        '<button class="mapTile ' +
        (order >= 0 ? 'chosen' : '') +
        '" data-key="' +
        key +
        '" aria-pressed="' +
        (order >= 0) +
        '"><canvas width="360" height="200"></canvas><strong>' +
        v.title +
        '</strong><b>' +
        (order < 0 ? '+' : order + 1) +
        '</b></button>'
      );
    })
    .join('');
  $('mapCards')
    .querySelectorAll('.mapTile')
    .forEach((el) => {
      paint(el.querySelector('canvas'), makePreview({ ...choice, deck: [el.dataset.key] }), [], true);
    });
  $('skinCards').innerHTML = Object.entries(skins)
    .map(
      ([id, s]) =>
        '<button class="swatch ' +
        (choice.skin === id ? 'chosen' : '') +
        '" data-skin="' +
        id +
        '" aria-pressed="' +
        (choice.skin === id) +
        '"><i style="background:linear-gradient(130deg,' +
        s.base +
        ' 60%,' +
        s.wall +
        ' 60%)"></i>' +
        s.name +
        '</button>'
    )
    .join('');
  $('mapHint').textContent = onlyStyle
    ? '皮肤只改变画面，赛制和碰撞保持不变。'
    : chooseFixed
      ? '选一张或多张，按勾选顺序轮换。已选 ' + choice.deck.length + ' 张。'
      : '第一张地图预览 · 可更换种子生成一组新图。';
  $('useMap').disabled = chooseFixed && !choice.deck.length;
  const opt = { ...choice, deck: chooseFixed ? [showing] : [] };
  const world = onlyStyle
    ? makePreview(choice, g?.done && editing ? history.length + 1 : g?.round || 1)
    : makePreview(opt);
  paint($('mapDetail'), world, [], true);
  $('detailName').textContent = world.mapTitle;
  $('detailInfo').textContent = venues[world.venue]?.note || '种子 ' + choice.seed;
}
function openMapDialog() {
  if (busyIO || busy) return;
  onlyStyle = editing || watching;
  priorPause = paused;
  if (watching) {
    paused = true;
    updateControls();
  }
  choice = mapPrefs(settings());
  chooseFixed = choice.deck.length > 0;
  showing = choice.deck[0] || 'courtyard';
  $('seed').value = choice.seed;
  $('maps').value = choice.maps;
  setMapDialog();
  $('mapDialog').showModal();
}
$('mapDialog').addEventListener('close', () => {
  if (watching) {
    paused = priorPause;
    lastTime = performance.now();
    updateControls();
  }
});
$('mapCards').onclick = (e) => {
  const btn = e.target.closest('button');
  if (!btn) return;
  const key = btn.dataset.key,
    idx = choice.deck.indexOf(key);
  if (idx !== -1) choice.deck.splice(idx, 1);
  else choice.deck.push(key);
  showing = idx !== -1 && choice.deck.length ? choice.deck.at(-1) : key;
  setMapDialog();
};
$('skinCards').onclick = (e) => {
  const btn = e.target.closest('button');
  if (!btn) return;
  choice.skin = btn.dataset.skin;
  setMapDialog();
};
$('fixedMode').onclick = () => {
  chooseFixed = true;
  setMapDialog();
};
$('randomMode').onclick = () => {
  chooseFixed = false;
  setMapDialog();
};
$('seed').onchange = () => {
  choice.seed = clamp(Math.floor(+$('seed').value || 1), 1, 99999999);
  $('seed').value = choice.seed;
  setMapDialog();
};
$('maps').onchange = () => {
  choice.maps = +$('maps').value;
  setMapDialog();
};
$('shuffle').onclick = () => {
  $('seed').value = 1 + Math.floor(Math.random() * 9999999);
  $('seed').onchange();
};
$('useMap').onclick = () => {
  if (onlyStyle) arenaPrefs.skin = choice.skin;
  else arenaPrefs = { ...choice, deck: chooseFixed ? choice.deck : [] };
  if (g) {
    g.skin = choice.skin;
    floorCache = null;
  }
  if (watching) render(true);
  else preview();
  save();
  $('mapDialog').close();
};
$('closeMap').onclick = () => $('mapDialog').close();
$('chooseMap').onclick = $('themeLive').onclick = openMapDialog;
