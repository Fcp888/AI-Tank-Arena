'use strict';
const paints = [
  '#ff824c',
  '#579dff',
  '#af83ff',
  '#38d4aa',
  '#ffcb38',
  '#fc71ae',
  '#52d6ed',
  '#ec574f',
  '#7394fe',
  '#b0dc43',
  '#cd83de',
  '#eba45c',
];
function color(id) {
  return paints[id] || 'hsl(' + ((id * 137.508 + 59) % 360) + ' 74% 63%)';
}
const ink = '#202838';
function box(c, x, y, w, h, r, fill, stroke, lw = 2) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  if (fill) {
    c.fillStyle = fill;
    c.fill();
  }
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = lw;
    c.stroke();
  }
}
function circle(c, x, y, r, fill, stroke, lw = 2) {
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  if (fill) {
    c.fillStyle = fill;
    c.fill();
  }
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = lw;
    c.stroke();
  }
}
function line(c, points, col, width) {
  c.lineWidth = width;
  c.strokeStyle = col;
  c.beginPath();
  points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.stroke();
}
function tankArt(c, x, y, body, aim, size, paint, frozen = false) {
  c.save();
  c.translate(x, y);
  c.scale(size / 100, size / 100);
  c.lineJoin = 'round';
  c.lineCap = 'round';
  c.save();
  c.rotate(body + Math.PI / 2);
  box(c, -41, -32, 82, 79, 14, '#0a102035');
  for (const s of [-1, 1]) {
    const p = s * 32;
    box(c, p - 10, -39, 20, 78, 7, '#3e485c', ink, 5);
    for (let t = -32; t <= 32; t += 9)
      line(
        c,
        [
          [p - 6, t],
          [p + 6, t],
        ],
        '#7c8798',
        3
      );
    box(c, p - 7, -34, 14, 10, 3, paint);
    box(c, p - 7, 24, 14, 10, 3, paint);
  }
  box(c, -27, -35, 54, 70, 10, paint, ink, 5);
  box(c, -22, -30, 44, 7, 3, '#ffffff60');
  box(c, -22, 16, 44, 14, 4, '#00000024');
  for (let j = -12; j <= 12; j += 8)
    line(
      c,
      [
        [j, 21],
        [j, 26],
      ],
      '#1118239e',
      3
    );
  c.restore();
  c.rotate(aim + Math.PI / 2);
  circle(c, 0, 2, 23, '#151d2c70');
  box(c, -7, -54, 14, 45, 4, paint, ink, 5);
  box(c, -9, -55, 18, 11, 3, paint, ink, 4);
  line(
    c,
    [
      [-2, -39],
      [-2, -20],
    ],
    '#ffffff90',
    2.5
  );
  circle(c, 0, 0, 21, paint, ink, 5);
  circle(c, -1, -2, 14, '#ffffff30');
  circle(c, -4, -5, 8, '#ffffff43');
  line(
    c,
    [
      [-6, 11],
      [6, 11],
    ],
    '#00000048',
    3.4
  );
  if (frozen) circle(c, 0, 0, 48, '#8debff90', '#27acc8', 4);
  c.restore();
}
function portrait(canvas, id) {
  const c = canvas.getContext('2d'),
    size = canvas.width;
  c.clearRect(0, 0, size, size);
  tankArt(c, size / 2, size / 2, -1.02, -0.82, size * 0.92, color(id));
}
function itemArt(c, p, time) {
  const x = p.x * 100,
    y = p.y * 100 + Math.sin(time * 3 + p.cell) * 2;
  const col = { shield: '#168fce', beam: '#ec8a16', ice: '#14ae92' }[p.type];
  c.save();
  c.translate(x, y);
  c.lineJoin = 'round';
  c.lineCap = 'round';
  box(c, -24, -21, 48, 48, 13, '#10152820');
  box(c, -24, -24, 48, 48, 13, '#fff', col, 3.5);
  if (p.type === 'shield') {
    c.fillStyle = col;
    c.beginPath();
    c.moveTo(0, -16);
    c.lineTo(14, -10);
    c.quadraticCurveTo(15, 9, 0, 16);
    c.quadraticCurveTo(-15, 9, -14, -10);
    c.closePath();
    c.fill();
    line(
      c,
      [
        [-7, -6],
        [-6, 1],
        [-2, 6],
      ],
      '#fff9',
      3
    );
  } else if (p.type === 'beam') {
    c.beginPath();
    c.moveTo(2, -16);
    c.lineTo(-12, 3);
    c.lineTo(-2, 3);
    c.lineTo(-6, 17);
    c.lineTo(13, -4);
    c.lineTo(3, -4);
    c.lineTo(8, -16);
    c.closePath();
    c.fillStyle = col;
    c.fill();
  } else
    for (let i = 0; i < 6; i++) {
      c.rotate(TAU / 6);
      line(
        c,
        [
          [0, 0],
          [0, 16],
        ],
        col,
        3.6
      );
      line(
        c,
        [
          [-5, 11],
          [0, 7],
          [5, 11],
        ],
        col,
        3
      );
    }
  c.restore();
}
function floorArt(c, g) {
  const palette = skins[g.skin] || skins.porcelain;
  c.fillStyle = palette.base;
  c.fillRect(0, 0, W * 100, H * 100);
  for (let x = 0; x < W; x++)
    for (let y = 0; y < H; y++) {
      if ((x + y) % 2 === 0) {
        c.fillStyle = palette.tile;
        c.fillRect(x * 100, y * 100, 100, 100);
      }
      circle(c, x * 100, y * 100, 2.6, palette.dot);
    }
  c.save();
  c.translate(W * 50, H * 50);
  circle(c, 0, 0, 116, null, palette.muted, 4);
  circle(c, 0, 0, 100, null, palette.muted, 2);
  for (let i = 0; i < 4; i++) {
    c.rotate(TAU / 4);
    line(
      c,
      [
        [0, 90],
        [0, 124],
      ],
      palette.muted,
      4
    );
  }
  c.restore();
  for (const t of g.tanks) {
    const x = px(t.home) * 100,
      y = py(t.home) * 100;
    c.save();
    c.translate(x, y);
    c.globalAlpha = 0.11;
    box(c, -47, -47, 94, 94, 11, color(t.id));
    c.globalAlpha = 0.34;
    for (let j = 0; j < 4; j++) {
      c.rotate(Math.PI / 2);
      line(
        c,
        [
          [-28, -40],
          [-40, -40],
          [-40, -28],
        ],
        color(t.id),
        5
      );
    }
    c.restore();
  }
  c.lineCap = 'round';
  c.lineJoin = 'round';
  const walls = new Path2D();
  g.map.horizontal.forEach((row, y) =>
    row.forEach((v, x) => {
      if (v) {
        walls.moveTo(x * 100, y * 100);
        walls.lineTo(x * 100 + 100, y * 100);
      }
    })
  );
  g.map.vertical.forEach((row, y) =>
    row.forEach((v, x) => {
      if (v) {
        walls.moveTo(x * 100, y * 100);
        walls.lineTo(x * 100, y * 100 + 100);
      }
    })
  );
  c.save();
  c.translate(0, 4);
  c.strokeStyle = '#15203a30';
  c.lineWidth = 13;
  c.stroke(walls);
  c.restore();
  if (palette.night) {
    c.shadowColor = palette.wall;
    c.shadowBlur = 14;
  }
  c.strokeStyle = palette.wall;
  c.lineWidth = 11;
  c.stroke(walls);
  c.shadowBlur = 0;
  c.strokeStyle = palette.edge;
  c.lineWidth = 5;
  c.stroke(walls);
  c.strokeStyle = palette.night ? palette.edge : palette.wall;
  c.lineWidth = 20;
  c.strokeRect(0, 0, W * 100, H * 100);
}
let floorCache = null;
function beamArt(c, path, limit, col, width) {
  c.save();
  c.lineJoin = 'round';
  c.beginPath();
  c.moveTo(path[0].x * 100, path[0].y * 100);
  for (const q of path) {
    const d = Math.min(limit, q.end) - q.start;
    c.lineTo((q.x + d * q.dx) * 100, (q.y + d * q.dy) * 100);
    if (q.end >= limit) break;
  }
  c.strokeStyle = col;
  c.lineWidth = width;
  c.stroke();
  c.restore();
}
function tags(c, g, names) {
  const used = [];
  c.font = 'bold 24px "Segoe UI","Microsoft YaHei",sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  const live = g.tanks.filter((t) => t.alive);
  for (const t of live) {
    const x = t.x * 100,
      y = t.y * 100;
    let name = names[t.id];
    if (live.length > 12) name = '#' + (t.id + 1);
    while (c.measureText(name).width > 198) name = name.slice(0, -2) + '…';
    const w = c.measureText(name).width + 28,
      h = 34;
    const candidates = [
      [x, y - 65],
      [x, y + 65],
      [x + w / 2 + 42, y],
      [x - w / 2 - 42, y],
      [x, y - 107],
      [x, y + 107],
    ];
    let best;
    for (const [u, v] of candidates) {
      const xx = clamp(u, w / 2 + 13, W * 100 - w / 2 - 13),
        yy = clamp(v, 31, H * 100 - 31);
      const cost =
        Math.abs(xx - u) +
        Math.abs(yy - v) +
        g.balls.filter(
          (b) => Math.abs(b.x * 100 - xx) < w / 2 + 13 && Math.abs(b.y * 100 - yy) < h / 2 + 12
        ).length *
          125 +
        used.filter((b) => Math.abs(b.x - xx) < (w + b.w) / 2 + 6 && Math.abs(b.y - yy) < h + 5).length *
          500 +
        live.filter(
          (b) => Math.abs(b.x * 100 - xx) < w / 2 + 30 && Math.abs(b.y * 100 - yy) < h / 2 + 34
        ).length *
          1000;
      if (!best || cost < best.cost) best = { x: xx, y: yy, w, cost };
    }
    used.push(best);
    box(c, best.x - w / 2, best.y - 17, w, 34, 10, '#192234f5', color(t.id), 2.5);
    c.fillStyle = '#fff';
    c.fillText(name, best.x, best.y - 1);
    const z = 46 / g.hp;
    for (let k = 0; k < g.hp; k++)
      box(
        c,
        best.x - 22 + k * z,
        best.y + 16,
        z - 2,
        6,
        2,
        k < t.hp ? color(t.id) : '#667084',
        ink,
        1.6
      );
  }
}
function paint(canvas, g, names, preview = false) {
  const c = canvas.getContext('2d');
  c.setTransform(canvas.width / (W * 100), 0, 0, canvas.height / (H * 100), 0, 0);
  if (!floorCache || floorCache.game !== g) {
    const f = document.createElement('canvas');
    f.width = W * 100;
    f.height = H * 100;
    floorArt(f.getContext('2d'), g);
    floorCache = { game: g, canvas: f };
  }
  c.drawImage(floorCache.canvas, 0, 0);
  c.lineCap = 'round';
  for (const p of g.items) itemArt(c, p, g.time);
  for (const b of g.balls) {
    if (b.type === 'beam') {
      c.save();
      c.setLineDash([12, 9]);
      beamArt(c, b.path, Infinity, '#df761880', 4);
      c.restore();
    } else {
      const col = b.type === 'ice' ? '#16bdcf' : color(b.id);
      for (let i = 4; i > 0; i--) {
        const p = positionOn(b.path, b.s - i * 0.067);
        c.globalAlpha = (5 - i) * 0.14;
        circle(c, p.x * 100, p.y * 100, 7 - i * 0.7, col);
      }
      c.globalAlpha = 1;
      circle(c, b.x * 100, b.y * 100, 7.5, col, skins[g.skin]?.night ? '#fcfbfb' : ink, 2.5);
    }
  }
  for (const t of g.tanks) {
    const x = t.x * 100,
      y = t.y * 100;
    if (!t.alive) {
      circle(c, x, y, 24, '#252d3b10');
      line(
        c,
        [
          [x - 8, y - 8],
          [x + 8, y + 8],
        ],
        '#28304a40',
        6
      );
      line(
        c,
        [
          [x + 8, y - 8],
          [x - 8, y + 8],
        ],
        '#28304a40',
        6
      );
      continue;
    }
    const col = color(t.id);
    if (t.shield) circle(c, x, y, 48, '#4acfff30', '#1bafe7', 4);
    tankArt(c, x, y, t.body, t.angle, preview ? 92 : 65, col, t.freeze > 0);
    if (t.special) itemArtScaled(c, t);
  }
  for (const f of g.fx) {
    const k = (g.time - f.start) / f.duration;
    const x = f.x * 100,
      y = f.y * 100;
    c.save();
    c.globalAlpha = 1 - k;
    if (f.type === 'beam') {
      beamArt(c, f.path, f.to, '#fa952584', 19);
      beamArt(c, f.path, f.to, '#ff7334', 9);
      beamArt(c, f.path, f.to, '#fff7a1', 4);
    } else if (f.type === 'flash') {
      circle(
        c,
        x + Math.cos(f.angle) * 42,
        y + Math.sin(f.angle) * 42,
        14 * (1 - k),
        '#ffce4c',
        '#ff8036',
        3
      );
    } else if (f.type === 'bounce') {
      circle(c, x, y, 6 + 12 * k, null, '#ffa51d', 4);
    } else {
      const r = f.type === 'out' ? 75 : 44,
        col = f.type === 'ice' ? '#41c5ea' : color(f.id);
      circle(c, x, y, 15 + k * r, null, col, 7 - 4 * k);
      for (let i = 0; i < 10; i++) {
        const a = (TAU * i) / 10 + (f.id % 5),
          d = (0.5 + k) * r * (i % 2 ? 0.7 : 1);
        circle(c, x + d * Math.cos(a), y + d * Math.sin(a), 8 * (1 - k), i % 3 ? col : ink);
      }
    }
    c.restore();
  }
  if (!preview) tags(c, g, names);
}
function itemArtScaled(c, t) {
  c.save();
  c.translate(t.x * 100 + 29, t.y * 100 - 25);
  c.scale(0.6, 0.6);
  itemArt(c, { x: 0, y: 0, cell: 0, type: t.special }, 0);
  c.restore();
}
