'use strict';
const fs = require('fs'),
  vm = require('vm'),
  assert = require('node:assert/strict');
const files = [
  'src/roster.js',
  ...fs
    .readdirSync('bots')
    .sort()
    .map((f) => 'bots/' + f),
  'src/maze.js',
  'src/arena.js',
];
const api = vm.runInThisContext(
  files.map((f) => fs.readFileSync(f, 'utf8')).join('\n') +
    '\n;({Arena,players,N,W,H,SPEED,HZ,DT,WALL,RADIUS,TAU,dist,BOUNCES,COOLDOWN});'
);
const { Arena, players, N, W, H, SPEED, HZ, DT, WALL, RADIUS, TAU, dist, BOUNCES, COOLDOWN } = api;
const idle = { decide: () => ({ move: { x: 0, y: 0 }, fire: false }) };
function dummy(n = 3) {
  const g = new Arena(13, 1, new Array(n).fill(idle), false, 4, 1);
  for (let y = 1; y < H; y++) g.map.horizontal[y].fill(0);
  g.map.vertical.forEach((r) => r.fill(0, 1, W));
  return g;
}
function near(a, b, tol = 1e-7) {
  assert(Math.abs(a - b) < tol, a + ' vs ' + b);
}
for (let i = 0; i < 360; i++) {
  let g = dummy(2),
    t = g.tanks[0];
  t.x = 8;
  t.y = 5;
  const a = (i * TAU) / 360,
    x = Math.cos(a),
    y = Math.sin(a);
  g.step([{ move: { x: 1000 * x, y: 1000 * y }, aim: null, fire: false }]);
  near(t.vx, SPEED * x);
  near(t.vy, SPEED * y);
}
console.log('All 360 headings and diagonal speed cap OK');
{
  const g = dummy(),
    t = g.tanks[0];
  t.x = 5;
  t.y = 5;
  t.angle = 0;
  for (let i = 0; i < 240; i++) g.step([{ fire: true, move: { x: 0, y: 0 }, speed: 4000, cd: 0 }]);
  assert.deepEqual(
    g.shots.map((b) => b.frame),
    [48, 96, 144, 192, 240]
  );
  const path = g.map.trace({ x: 2, y: 5 }, 0, 23, BOUNCES);
  near(path.at(-1).end, 23);
  near(path.at(-1).ex, 11);
  g.map.vertical[5][3] = g.map.vertical[5][4] = 1;
  const p = g.map.trace({ x: 3.5, y: 5.5 }, 0, 23, BOUNCES);
  assert.equal(p.length, 7);
  near(p.at(-1).end, 6.5);
  console.log('Fire interval, max distance, 6 bounces OK');
}
for (const shield of [false, true]) {
  const g = dummy();
  const [a, far, block] = g.tanks;
  Object.assign(a, { x: 2, y: 4.5, angle: 0 });
  Object.assign(far, { x: 7, y: 4.5 });
  Object.assign(block, { x: 4.5, y: 4.5, shield });
  for (let i = 0; i < 155; i++) g.step([{ fire: i === 47 }]);
  assert.equal(g.shots[0].victim, 2);
  assert.equal(far.hp, 4);
  assert.equal(block.hp, shield ? 4 : 3);
  assert.equal(block.shield, false);
  assert.equal(g.events.at(-1).kind, shield ? 'block' : 'hit');
  near(g.shots[0].points.at(-1)[1], 4.21);
}
console.log('Nearest moving-lane contact and shield interception OK');
{
  const g = dummy(),
    [a, far, moving] = g.tanks;
  Object.assign(a, { x: 2, y: 4.5, angle: 0 });
  Object.assign(far, { x: 7, y: 4.5 });
  Object.assign(moving, { x: 4.5, y: 3.7 });
  for (let i = 0; i < 135; i++)
    g.step([{ fire: i === 47 }, null, { move: i >= 48 && i <= 74 ? { x: 0, y: 1 } : { x: 0, y: 0 } }]);
  assert.equal(g.shots[0].victim, 2);
  assert.equal(far.hp, 4);
}
console.log('Moving tank entering path intercepted first OK');
let count = 0,
  frames = 0,
  sumShots = 0;
const checkGame = (g) => {
  while (!g.done) {
    g.step();
    for (const t of g.tanks) {
      assert(Number.isFinite(t.x) && Number.isFinite(t.y));
      assert(Math.hypot(t.vx, t.vy) <= SPEED + 1e-8);
      assert(t.x >= WALL + RADIUS - 1e-7 && t.y >= WALL + RADIUS - 1e-7 && t.x < W && t.y < H);
    }
  }
  const seed = g.seed,
    r = g.round;
  let last = {};
  for (const b of g.shots) {
    assert(b.frame - (last[b.id] || 0) >= COOLDOWN);
    last[b.id] = b.frame;
    assert(b.points.length <= 8 && b.points.length >= 2 && b.end !== 'active');
    let length = 0;
    for (let i = 1; i < b.points.length; i++) {
      const [f, x, y] = b.points[i],
        [f0, x0, y0] = b.points[i - 1];
      assert(f >= f0 - 1e-7);
      length += Math.hypot(x - x0, y - y0);
    }
    assert(length <= (b.type === 'beam' ? 45 : 23) + 1e-6);
  }
  const reply = new Arena(seed, r, g.bots, true, 4, 2);
  for (const row of g.tape) reply.step({}, row);
  assert.deepEqual(reply.shots, g.shots);
  assert.deepEqual(reply.track, g.track);
  assert.deepEqual(reply.events, g.events);
  count++;
  frames += g.frame;
  sumShots += g.shots.length;
};
for (const n of [2, 3, 4, 5, 7, 12, 20, 32]) {
  const positions = Array.from({ length: n }, () => new Set());
  for (let i = 1; i <= n * 2; i++) {
    const g = new Arena(
      25,
      i,
      Array.from({ length: n }, (_, j) => players[j % 4]),
      true,
      4,
      2
    );
    g.tanks.forEach((t) => positions[t.id].add(t.home));
    assert.equal(new Set(g.tanks.map((t) => t.home)).size, n);
    if (i <= 4) checkGame(g);
  }
  assert(positions.every((s) => s.size === n));
}
console.log('Rotations, logs, deterministic frame replays', { count, frames, sumShots });
for (let r = 1; r <= 5; r++) {
  const g = new Arena(17, r, Array(5).fill(players[0]), true, 4, 1);
  while (!g.done) g.step();
  const normalized = JSON.stringify(g.shots.map((s) => [s.frame, g.tanks[s.id].slot, s.points]));
  if (r === 1) globalThis.first = normalized;
  else assert.equal(normalized === globalThis.first, true);
}
console.log('5 identical players across 5 seat rotations have identical physics per spawn. PASS');
