'use strict';
// Orthographic illustration for the save selector. The hull number follows the selected slot.
function garage(number) {
  const c = $('garage').getContext('2d');
  c.setTransform(1.72, 0, 0, 1.72, 98, 53);
  c.clearRect(0, 0, 700, 320);
  const P = (x, y, z) => [348 + x * 0.91 - y * 0.66, 186 + x * 0.324 + y * 0.46 - z * 0.9];
  const paint = (pts, fill, outline = null, w = 1) => {
    c.beginPath();
    for (const [i, p] of pts.entries()) {
      const [u, v] = P(...p);
      if (!i) c.moveTo(u, v);
      else c.lineTo(u, v);
    }
    c.closePath();
    if (fill) {
      c.fillStyle = fill;
      c.fill();
    }
    if (outline) {
      c.strokeStyle = outline;
      c.lineWidth = w;
      c.stroke();
    }
  };
  function oct(x, y, a, b, k) {
    return [
      [x - a + k, y - b],
      [x + a - k, y - b],
      [x + a, y - b + k],
      [x + a, y + b - k],
      [x + a - k, y + b],
      [x - a + k, y + b],
      [x - a, y + b - k],
      [x - a, y - b + k],
    ];
  }
  function project(points, z) {
    return points.map((p) => [...p, z]);
  }
  function prism(shape, z, h, top, front, side, stroke = '#0e1b20', trim = 1) {
    const low = project(shape, z),
      high = project(
        shape.map(([x, y]) => [x * trim, y * trim]),
        z + h
      );
    for (let i = 0; i < shape.length; i++) {
      const j = (i + 1) % shape.length,
        dx = shape[j][0] - shape[i][0],
        dy = shape[j][1] - shape[i][1];
      if (dy * 0.66 - dx * 0.91 > 0)
        paint([low[i], low[j], high[j], high[i]], dy > 0 ? front : side, stroke, 0.9);
    }
    paint(high, top, stroke, 1.25);
  }
  function slab(x, y, a, b, z, h, t, f, s, k = 0) {
    prism(oct(x, y, a, b, k), z, h, t, f, s);
  }
  function disk(x, y, z, r, fill, vertical = false, stroke = null) {
    paint(
      Array.from({ length: 40 }, (_, i) => {
        const a = (i * Math.PI) / 20;
        return [
          x + Math.cos(a) * r,
          y + (vertical ? 0 : Math.sin(a) * r),
          z + (vertical ? Math.sin(a) * r : 0),
        ];
      }),
      fill,
      stroke
    );
  }
  c.lineJoin = 'round';
  for (let i = -18; i < 18; i++) {
    const a = i * 44;
    paint(
      [
        [a, -700, 0],
        [a, 700, 0],
      ],
      null,
      '#acf9c517',
      0.85
    );
    paint(
      [
        [-700, a, 0],
        [700, a, 0],
      ],
      null,
      '#acf9c517',
      0.85
    );
    for (let j = -7; j <= 7; j++)
      if ((j + i) % 3 === 0) paint(project(oct(a, j * 44, 1.75, 1.75, 0), 0), '#caffaf37');
  }
  for (const [x, y] of [
    [-215, -125],
    [205, -140],
    [-242, 98],
    [188, 92],
  ]) {
    const a = x > 0 ? -39 : 39,
      b = y > 0 ? -35 : 35;
    line(c, [P(x + a, y, 0), P(x, y, 0), P(x, y + b, 0)], '#b9fa8270', 2);
  }
  for (let i = 0; i < 9; i++) paint(project(oct(-10, 12, 128 + i * 3, 93 + i * 3, 31), 0), '#0108082a');
  for (const y of [-72, 72]) {
    for (let k = 0; k < 11; k++)
      paint(project(oct(-144 - k * 16, y, 4, 21, 2), 0), 'rgba(155,194,183,' + (0.14 - k * 0.012) + ')');
    slab(0, y, 122, 22, 6, 54, '#596075', '#151d2b', '#1a2330', 9);
    for (let j = -113; j < 122; j += 15)
      slab(j, y, 5, 22.5, 59, 4, '#566273', '#253044', '#364451', 1.5);
    for (let j = -94; j <= 95; j += 38) {
      disk(j, y + 22.5, 32, 18, '#111923', true, '#536474');
      disk(j, y + 23, 32, 12, '#3a4950', true, '#050f17');
      disk(j, y + 24, 32, 6, '#788b85', true, '#111d29');
      disk(j, y + 25, 32, 3, '#1d2c32', true);
    }
    for (let j = -112; j <= 115; j += 15)
      paint(
        [
          [j - 5, y + 23, 7],
          [j + 5, y + 23, 7],
          [j + 5, y + 23, 14],
          [j - 5, y + 23, 14],
        ],
        '#4e5a66',
        '#141d29'
      );
    for (let k = 0; k < 4; k++)
      paint(
        [
          [122, y - 13, 9 + k * 13],
          [122, y + 13, 9 + k * 13],
          [122, y + 13, 16 + k * 13],
          [122, y - 13, 16 + k * 13],
        ],
        '#3f4e57',
        '#111a25'
      );
  }
  const bright = '#c4f868',
    lit = '#edffbf',
    front = '#88b347',
    side = '#557e3b',
    dark = '#2e4141';
  prism(oct(0, 0, 121, 64, 15), 33, 48, '#759453', side, '#446233', '#122523', 0.91);
  for (const y of [-75, 75]) {
    slab(0, y, 120, 15, 63, 12, '#73904e', '#486134', dark, 7);
    for (let j = 0; j < 4; j++) {
      const x = -87 + j * 58;
      slab(x, y, 27, 16, 72, 7, j === 1 ? '#9dc956' : bright, front, side, 4);
      disk(x - 19, y + 7, 79.8, 2, '#58723c');
      disk(x + 19, y - 7, 79.8, 2, '#58723c');
    }
    slab(102, y, 14, 14, 74, 6, dark, '#222f32', '#1b2c2c', 3);
    paint(
      [
        [116, y - 9, 75],
        [116, y + 9, 75],
        [116, y + 9, 80],
        [116, y - 9, 80],
      ],
      lit
    );
  }
  prism(oct(0, 0, 117, 62, 12), 68, 20, '#a6d855', front, side, '#1f3226', 0.94);
  for (let j = -99; j < -57; j += 7) slab(j, 0, 2, 41, 88, 1, dark, side, side, 1);
  slab(88, 0, 14, 44, 88, 2, '#91b64c', '#708d41', side, 4);
  for (const y of [-40, 40]) slab(91, y, 17, 3, 90, 1, lit, front, front);
  disk(-7, 0, 88, 57, '#2b3a36', false, '#0e231e');
  disk(-7, 0, 89, 51, '#739548');
  // Turn the turret independently of the hull.
  const r = -0.86,
    ca = Math.cos(r),
    sa = Math.sin(r);
  const rot = (pts) => pts.map(([x, y]) => [x * ca - y * sa - 5, x * sa + y * ca]);
  const part = (x, y, a, b, z, h, t, f, s, k = 2) => prism(rot(oct(x, y, a, b, k)), z, h, t, f, s);
  prism(rot(oct(0, 0, 70, 53, 22)), 89, 13, '#627836', '#557537', '#314733');
  prism(rot(oct(0, 0, 71, 53, 21)), 101, 38, bright, front, side, '#233225', 0.85);
  paint(project(rot(oct(-4, 0, 55, 40, 14)), 140), null, '#efffc39a', 1.5);
  for (const i of [-1, 1]) part(-2, i * 39, 29, 3, 140, 1, lit, front, side, 1);
  part(-65, 0, 9, 29, 99, 28, dark, '#303c3c', '#344242', 3);
  const [hx, hy] = rot([[-18, 4]])[0];
  disk(hx, hy, 141, 24, '#4b682a');
  disk(hx, hy, 143, 21, '#8eb346', false, '#37462a');
  disk(hx, hy, 146, 19, '#bbe666');
  part(-19, 4, 8, 2.5, 147, 3, dark, dark, dark);
  part(23, -6, 12, 10, 140, 5, dark, '#35482c', '#233424');
  part(23, -6, 6, 7, 145, 2, '#84bbc0', '#375566', '#2d484c');
  part(66, 0, 21, 23, 103, 29, '#607456', '#374b41', '#31483b', 6);
  function pipe(a, b, w, z, t, f, s) {
    const q = rot([
      [a, -w],
      [b, -w],
      [b, w],
      [a, w],
    ]);
    const points = q.map(([x, y], i) => [x, y, z + (i === 0 || i === 3 ? a : b) * 0.16]);
    const hi = points.map(([x, y, z]) => [x, y, z + w * 1.4]);
    paint([points[2], points[3], hi[3], hi[2]], s, '#13242a');
    paint([points[1], points[2], hi[2], hi[1]], f, '#13242a');
    paint(hi, t, '#13242a');
  }
  pipe(73, 206, 10, 103, '#52605e', '#1d2830', '#202e33');
  pipe(78, 109, 14, 100, '#8aa343', dark, side);
  pipe(151, 157, 11, 102, bright, side, front);
  pipe(162, 168, 11, 102, bright, side, front);
  pipe(198, 226, 15, 100, '#617072', '#1a2331', '#36484a');
  pipe(223, 228, 12, 101, '#455058', '#101d27', '#28333a');
  const [u, v] = P(12, 48, 116);
  c.save();
  c.translate(u, v);
  c.transform(1, -0.06, 0, 1, 0, 0);
  c.font = 'bold 22px Bahnschrift, sans-serif';
  c.fillStyle = '#ecffbf';
  c.fillText(String(number).padStart(2, '0'), 0, 0);
  c.restore();
}
