'use strict';
// 游戏里的距离以一格为单位。左右、上下两格共用同一条边。
const W = 18,
  H = 10,
  N = W * H,
  TAU = Math.PI * 2;
const px = (i) => (i % W) + 0.5,
  py = (i) => Math.floor(i / W) + 0.5;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const cellOf = (p) => clamp(Math.floor(p.y), 0, H - 1) * W + clamp(Math.floor(p.x), 0, W - 1);
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
function randomFrom(seed) {
  let x = seed | 0;
  return () => {
    x = (x + 0x6d2b79f5) | 0;
    let z = Math.imul(x ^ (x >>> 15), 1 | x);
    z ^= z + Math.imul(z ^ (z >>> 7), z | 61);
    return ((z ^ (z >>> 14)) >>> 0) / 4294967296;
  };
}
// 手工地图只声明墙段。每张图都使用同一套最短路和连续碰撞算法。
const venues = {
  courtyard: { title: '十字庭院', note: '四角掩体 · 中央交汇' },
  circuit: { title: '双环回廊', note: '内外环路 · 多个入口' },
  locks: { title: '潮汐闸门', note: '错位通道 · 长距反弹' },
  islands: { title: '星散群岛', note: '短墙分散 · 灵活绕行' },
  station: { title: '镜像站台', note: '左右对称 · 双翼对峙' },
  open: { title: '无界广场', note: '无内部障碍 · 自由移动' },
};
function drawVenue(id, h, v) {
  const Hline = (x, y, d) => {
    for (let i = x; i < x + d; i++) h[y][i] = 1;
  };
  const Vline = (x, y, d) => {
    for (let i = y; i < y + d; i++) v[i][x] = 1;
  };
  // 以场地的水平和垂直中线为轴镜像墙段。
  function mirror(direction, x, y, n) {
    const horiz = direction === 'h';
    for (const a of [x, W - x - (horiz ? n : 0)])
      for (const b of [y, H - y - (horiz ? 0 : n)]) (horiz ? Hline : Vline)(a, b, n);
  }
  const row = (x, y, n) => mirror('h', x, y, n);
  const col = (x, y, n) => mirror('v', x, y, n);
  if (id === 'courtyard') {
    row(2, 2, 3);
    col(5, 2, 2);
    row(1, 4, 2);
    row(7, 3, 1);
    col(7, 3, 1);
    col(3, 5, 1);
    row(5, 5, 2);
    Hline(8, 5, 2);
    Vline(9, 1, 1);
    Vline(9, 8, 1);
  } else if (id === 'circuit') {
    row(3, 2, 5);
    col(3, 2, 2);
    row(6, 4, 2);
    col(6, 4, 1);
    row(0, 5, 2);
    col(5, 0, 1);
    Vline(9, 4, 2);
  } else if (id === 'locks') {
    for (let i = 0; i < 5; i++) {
      const x = 3 + i * 3;
      Vline(x, i % 2 ? 3 : 0, 7);
      Hline(x - 1, i % 2 ? 3 : 7, 2);
    }
  } else if (id === 'islands') {
    row(1, 3, 2);
    row(4, 1, 2);
    col(4, 3, 1);
    row(6, 4, 2);
    col(7, 2, 1);
    col(2, 4, 1);
    row(4, 5, 1);
    Vline(9, 2, 2);
    Vline(9, 6, 2);
  } else if (id === 'station') {
    col(3, 1, 2);
    row(3, 3, 3);
    row(5, 1, 2);
    col(7, 1, 1);
    col(7, 4, 1);
    row(1, 5, 3);
    row(8, 3, 1);
    Vline(9, 4, 2);
  }
}
function createMaze(random, id = 'random') {
  // 打乱内部墙的顺序，打通全部格子，再开一些近路。
  const horizontal = Array.from({ length: H + 1 }, () => new Uint8Array(W).fill(1));
  const vertical = Array.from({ length: H }, () => new Uint8Array(W + 1).fill(1));
  const adj = Array.from({ length: N }, () => []),
    edges = [];
  const root = Array.from({ length: N }, (_, i) => i);
  function find(i) {
    while (root[i] !== i) i = root[i] = root[root[i]];
    return i;
  }
  for (let i = 0; i < N; i++) {
    const x = i % W,
      y = Math.floor(i / W);
    if (x) edges.push([i, i - 1, vertical[y], x]);
    if (y) edges.push([i, i - W, horizontal[y], x]);
  }
  const fixed = Object.hasOwn(venues, id);
  if (fixed) {
    for (const [, , line, k] of edges) line[k] = 0;
    drawVenue(id, horizontal, vertical);
  }
  for (let k = edges.length - 1; !fixed && k > 0; k--) {
    const j = Math.floor(random() * (k + 1));
    [edges[k], edges[j]] = [edges[j], edges[k]];
  }
  for (const [a, b, line, k] of edges) {
    if (fixed ? !line[k] : find(a) !== find(b) || random() < 0.58) {
      root[find(a)] = find(b);
      line[k] = 0;
      adj[a].push(b);
      adj[b].push(a);
    }
  }
  // 每局只算一次最短路。所有选手可以读取相同的参考路点。
  const steps = adj.map((_, i) => {
    const queue = [i],
      ds = new Uint16Array(N).fill(65535);
    ds[i] = 0;
    for (let j = 0; j < queue.length; j++) {
      const a = queue[j];
      for (const b of adj[a])
        if (ds[b] === 65535) {
          ds[b] = ds[a] + 1;
          queue.push(b);
        }
    }
    return ds;
  });
  // 对方块边界逐格处理，拐角两条边都检查。光效和游戏判定使用相同的折线。
  function trace(p, angle, range, limit) {
    let dx = Math.cos(angle),
      dy = Math.sin(angle);
    let x = p.x,
      y = p.y,
      a = x,
      b = y,
      length = 0,
      start = 0;
    let u = clamp(Math.floor(x + dx * 1e-8), 0, W - 1),
      v = clamp(Math.floor(y + dy * 1e-8), 0, H - 1);
    const pieces = [];
    for (let k = 0; k < 160; k++) {
      const sx = Math.sign(dx),
        sy = Math.sign(dy);
      const vx = u + (sx > 0 ? 1 : 0),
        hy = v + (sy > 0 ? 1 : 0);
      const tx = Math.abs(dx) < 1e-9 ? Infinity : Math.max(0, (vx - x) / dx);
      const ty = Math.abs(dy) < 1e-9 ? Infinity : Math.max(0, (hy - y) / dy);
      const d = Math.min(tx, ty, range - length);
      x += dx * d;
      y += dy * d;
      length += d;
      const end = length >= range - 1e-8,
        crossX = tx < d + 1e-8,
        crossY = ty < d + 1e-8;
      const hitX = crossX && vertical[v][vx],
        hitY = crossY && horizontal[hy][u];
      if (end || hitX || hitY) {
        pieces.push({ x: a, y: b, dx, dy, start, end: length, ex: x, ey: y });
        if (end || pieces.length > limit) break;
        a = x;
        b = y;
        start = length;
      }
      if (hitX) dx = -dx;
      else if (crossX) u += sx;
      if (hitY) dy = -dy;
      else if (crossY) v += sy;
    }
    return pieces;
  }
  return { horizontal, vertical, adj, steps, trace };
}
function positionOn(path, s) {
  const q = path.find((e) => e.end >= s) || path[path.length - 1];
  const d = clamp(s, q.start, q.end) - q.start;
  return { x: q.x + q.dx * d, y: q.y + q.dy * d };
}
function crossing(p, path, lo, hi, r = 0.29) {
  for (const q of path) {
    if (lo > q.end || hi < q.start) continue;
    const z = clamp(
      (p.x - q.x) * q.dx + (p.y - q.y) * q.dy + q.start,
      Math.max(lo, q.start),
      Math.min(hi, q.end)
    );
    const x = q.x + q.dx * (z - q.start) - p.x,
      y = q.y + q.dy * (z - q.start) - p.y;
    if (x * x + y * y < r * r) {
      const m = (p.x - q.x) * q.dx + (p.y - q.y) * q.dy;
      const side = (p.x - q.x) * q.dy - (p.y - q.y) * q.dx;
      return Math.max(lo, q.start, q.start + m - Math.sqrt(Math.max(0, r * r - side * side)));
    }
  }
  return Infinity;
}
