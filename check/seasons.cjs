'use strict';
// Cross-check presets, fair spawn cycles, durations and long stalemates.
const fs = require('node:fs'),
  vm = require('node:vm'),
  assert = require('node:assert/strict');
const api = vm.runInThisContext(
  ['src/maze.js', 'src/arena.js'].map((f) => fs.readFileSync(f, 'utf8')).join('\n') +
    '\n;({Arena,createMaze,venues,randomFrom,HZ,N});'
);
const { Arena, createMaze, venues, randomFrom, HZ, N } = api;
const idle = { decide: () => ({ fire: false }) };
const deck = Object.keys(venues);
for (const key of deck) {
  const m = createMaze(randomFrom(1), key);
  assert.equal(m.steps.length, N);
  for (const row of m.steps)
    for (const distance of row) assert(distance < N, 'inaccessible cell in ' + key);
}
for (const n of [2, 3, 5, 9, 18, 32]) {
  const seats = deck.map(() => Array.from({ length: n }, () => new Set()));
  const bots = Array(n).fill(idle);
  let first;
  for (let r = 1; r <= deck.length * n + 1; r++) {
    const game = new Arena(99, r, bots, false, 1, 1, { deck, limit: 174, skin: 'neon' });
    if (!first) first = game;
    assert.equal(game.limit, 174);
    assert.equal(game.skin, 'neon');
    assert.equal(game.venue, deck[(r - 1) % deck.length]);
    assert.equal(game.rotation, Math.floor((r - 1) / deck.length) % n);
    if (r > deck.length * n) {
      assert.deepEqual(first.grid, game.grid);
      assert.notEqual(game.tanks[0].rngSeed, first.tanks[0].rngSeed);
    } else
      for (const t of game.tanks) {
        seats[game.mapNo - 1][t.id].add(t.home);
        assert.equal(game.observe(t).enemies.length, n - 1);
      }
  }
  assert(seats.every((players) => players.every((s) => s.size === n)));
}
console.log(deck.length, 'connected maps, arbitrary lineups, full spawn cycles and reset seeds PASS');
for (const seconds of [1, 7, 61, 601, 0]) {
  const game = new Arena(807, 10, [idle, idle], false, 4, 1, { deck: ['locks'], limit: seconds });
  const state = game.snapshot(game.tanks[0]);
  assert.equal(state.rules.limit, seconds || Infinity);
  assert.equal(state.rules.unlimited, !seconds);
  const count = HZ * (seconds || 2100);
  for (let i = 0; i < count; i++) {
    assert.equal(game.done, false);
    game.step();
  }
  assert.equal(game.frame, count);
  if (!seconds) {
    assert.equal(game.done, false);
    game.endRound();
    assert.equal(game.reason, 'manual');
  } else {
    assert.equal(game.done, true);
    assert.equal(game.reason, 'timeout');
  }
  assert.equal(game.winner, -1);
  assert.equal(game.track.at(-1)[0], count);
  console.log('duration', seconds || 'unlimited', count, 'frames PASS');
}
{
  const game = new Arena(3, 1, [idle, idle], false, 1, 1, { deck: ['open'], limit: 0 });
  const [t, e] = game.tanks;
  for (let j = 0; !game.done && j < 900; j++) game.step([{ aim: e, fire: true }]);
  assert.equal(game.reason, 'win');
  assert.equal(game.winner, t.id);
  assert.equal(game.shots[0].victim, e.id);
  console.log('Unlimited round ends on sole survivor PASS');
}
