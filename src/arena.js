'use strict';
const HZ = 60,
  DT = 1 / HZ,
  LIMIT = 60,
  SPEED = 2,
  BALL = 5.6,
  BOUNCES = 6,
  COOLDOWN = 48,
  TURN = 5.4,
  RADIUS = 0.235,
  WALL = 0.055,
  MAX_BOTS = 32;
const itemNames = { shield: '护盾', ice: '冰冻弹', beam: '激光' };
const point = (p) => p && Number.isFinite(p.x) && Number.isFinite(p.y);
// 每张地图固定出生点集合。完整赛程让每个选手轮流占用每个位置。
function spawnCells(count) {
  const corners = [W + 1, 2 * W - 2, N - W - 2, N - 2 * W + 1];
  if (count === 2) return [corners[0], corners[2]];
  if (count === 3) return [corners[0], corners[1], N - W - 9];
  const cells = corners.slice();
  while (cells.length < count) {
    let choice = -1,
      score = -1;
    for (let i = 0; i < N; i++) {
      const x = px(i),
        y = py(i);
      const d = Math.min(...cells.map((j) => Math.hypot(px(j) - x, py(j) - y)));
      const bonus = Math.min(1, x / 2, y / 2, (W - x) / 2, (H - y) / 2);
      if (d + bonus > score) {
        choice = i;
        score = d + bonus;
      }
    }
    cells.push(choice);
  }
  return cells;
}
class Arena {
  constructor(seed, round, bots, pickups = true, hp = 4, maps = 4, options = {}) {
    if (bots.length < 2 || bots.length > MAX_BOTS) throw Error('参赛数量应为 2 到 ' + MAX_BOTS + ' 辆');
    this.seed = seed;
    this.round = round;
    this.bots = bots;
    this.pickups = pickups;
    this.hp = hp;
    this.limit = options.limit ?? LIMIT;
    this.skin = options.skin || 'porcelain';
    const deck = options.deck || [];
    maps = deck.length || maps;
    this.mapNo = ((round - 1) % maps) + 1;
    this.venue = deck[this.mapNo - 1] || 'random';
    this.mapTitle = venues[this.venue]?.title || '迷宫 ' + this.mapNo;
    this.rotation = Math.floor((round - 1) / maps) % bots.length;
    const key = (seed + Math.imul(this.mapNo, 0x9e3779b9)) | 0;
    this.random = randomFrom(key);
    this.map = createMaze(this.random, this.venue);
    // 完整轮换后的新周期保留地形，更新道具与选手随机序列。
    const cycle = Math.floor((round - 1) / (maps * bots.length));
    const cycleKey = (key + Math.imul(cycle, 0x7feb352d)) | 0;
    if (cycle) this.random = randomFrom(cycleKey);
    this.frame = 0;
    this.time = 0;
    this.done = false;
    this.winner = -1;
    this.shots = [];
    this.track = [];
    this.tape = [];
    this.drops = [];
    this.events = [];
    this.fx = [];
    this.items = [];
    this.balls = [];
    const cells = spawnCells(bots.length);
    this.grid = {
      width: W,
      height: H,
      vertical: this.map.vertical.map((x) => [...x]),
      horizontal: this.map.horizontal.map((x) => [...x]),
    };
    this.tanks = bots.map((bot, id) => {
      const slot = (id + this.rotation) % bots.length,
        i = cells[slot];
      const a = Math.atan2(H / 2 - py(i), W / 2 - px(i));
      return {
        id,
        slot,
        x: px(i),
        y: py(i),
        home: i,
        vx: 0,
        vy: 0,
        body: a,
        angle: a,
        alive: true,
        hp,
        kills: 0,
        shield: false,
        freeze: 0,
        special: '',
        cd: 0.8,
        readyFrame: 48,
        action: {},
        memory: {},
        rng: randomFrom(cycleKey + slot * 7907 + 277),
        rngSeed: (cycleKey + slot * 7907 + 277) | 0,
      };
    });
    this.bySlot = this.tanks.slice().sort((a, b) => a.slot - b.slot);
    this.record('start');
    this.sample();
    if (pickups) {
      this.drop('shield', 0);
      this.drop('beam', 1);
      this.drop('ice', 2);
    }
  }
  sample() {
    this.track.push([
      this.frame,
      ...this.tanks
        .filter((t) => t.alive)
        .map((t) => [t.id, +t.x.toFixed(3), +t.y.toFixed(3), +t.angle.toFixed(3), t.hp]),
    ]);
  }
  record(kind, id = -1, other = -1, what = '', shot = 0) {
    const t = this.tanks[other >= 0 && kind !== 'block' ? other : id];
    this.events.push({
      time: this.time,
      frame: this.frame,
      kind,
      id,
      other,
      what,
      shot,
      x: t?.x,
      y: t?.y,
      hp: t?.hp,
    });
  }
  effect(type, p, id, duration, extra = {}) {
    this.fx.push({ type, x: p.x, y: p.y, id, start: this.time, duration, ...extra });
  }
  drop(type, offset) {
    const choices = [];
    for (let i = 0; i < N; i++) {
      if (px(i) < 2 || px(i) > W - 2 || py(i) < 1 || py(i) > H - 1) continue;
      const p = { x: px(i), y: py(i) };
      if (
        this.items.some((q) => dist(q, p) < 3.1) ||
        this.tanks.some((t) => t.alive && dist(t, p) < 2.2)
      )
        continue;
      if (offset !== undefined && Math.floor((p.x - 2) / ((W - 4) / 3)) !== offset) continue;
      choices.push(i);
    }
    if (choices.length) {
      const cell = choices[Math.floor(this.random() * choices.length)];
      this.items.push({ x: px(cell), y: py(cell), cell, type });
      this.drops.push([this.frame, type, px(cell), py(cell)]);
    }
  }
  danger(t, p) {
    let soon = Infinity;
    for (const b of this.balls)
      if (b.id !== t.id) {
        const at = crossing(p, b.path, b.s, b.type === 'beam' ? Infinity : b.s + BALL * 0.95);
        if (Number.isFinite(at))
          soon = Math.min(soon, b.type === 'beam' ? 0.25 - b.age : (at - b.s) / BALL);
      }
    return soon;
  }
  observe(t) {
    const here = cellOf(t),
      { steps, trace } = this.map;
    const describe = (p) => {
      const there = cellOf(p),
        n = steps[here][there];
      const next = n ? this.map.adj[here].find((k) => steps[k][there] < n) : here;
      const waypoint = n ? { x: px(next), y: py(next) } : { x: p.x, y: p.y };
      return { x: p.x, y: p.y, dist: dist(t, p), steps: n, waypoint };
    };
    const items = this.items
      .map((p) => ({ ...describe(p), type: p.type }))
      .sort((a, b) => a.steps - b.steps);
    const enemies = this.tanks
      .filter((e) => e !== t && e.alive)
      .sort((a, b) => a.slot - b.slot)
      .map((e) => {
        const info = describe(e);
        const line = trace(t, Math.atan2(e.y - t.y, e.x - t.x), info.dist + 0.01, 0);
        return {
          ...info,
          id: e.id,
          vx: e.vx,
          vy: e.vy,
          visible: line[0].end >= info.dist - 1e-6,
          hp: e.hp,
          shield: e.shield,
          frozen: e.freeze > 0,
          angle: e.angle,
          cooldown: e.cd,
          special: e.special,
        };
      })
      .sort((a, b) => a.steps - b.steps || a.dist - b.dist);
    const direct = enemies.find((e) => e.visible) || null;
    const balls = this.balls.map((b) => {
      const q = b.path.find((j) => j.end > b.s) || b.path[b.path.length - 1];
      return {
        id: b.id,
        bid: b.bid,
        type: b.type,
        x: b.x,
        y: b.y,
        vx: q.dx * BALL,
        vy: q.dy * BALL,
        next: { x: q.ex, y: q.ey },
        remaining: b.path[b.path.length - 1].end - b.s,
        delay: b.type === 'beam' ? 0.25 - b.age : 0,
      };
    });
    return {
      time: this.time,
      frame: this.frame,
      dt: DT,
      me: {
        id: t.id,
        x: t.x,
        y: t.y,
        vx: t.vx,
        vy: t.vy,
        hp: t.hp,
        shield: t.shield,
        special: t.special,
        angle: t.angle,
      },
      balls,
      grid: this.grid,
      rules: {
        speed: SPEED,
        turn: TURN,
        interval: COOLDOWN / HZ,
        ballSpeed: BALL,
        bounces: BOUNCES,
        limit: this.limit || Infinity,
        unlimited: this.limit === 0,
        hp: this.hp,
        pickups: this.pickups,
        radius: RADIUS,
        wallHalf: WALL,
        ballRadius: 0.055,
      },
      cooldown: t.cd,
      items,
      enemies,
      direct,
      threat: this.danger(t, t),
      random: t.rng,
      memory: t.memory,
      round: this.round,
    };
  }
  snapshot(t) {
    const state = this.observe(t);
    delete state.random;
    delete state.memory;
    return state;
  }
  decide(t, submitted) {
    const act = submitted ?? this.bots[t.id].decide(this.observe(t));
    let { x, y } = point(act.move) ? act.move : { x: 0, y: 0 };
    const length = Math.max(1, Math.hypot(x, y));
    x /= length;
    y /= length;
    const desired = point(act.aim) ? Math.atan2(act.aim.y - t.y, act.aim.x - t.x) : t.angle;
    // Repeated decisions share immutable actions, especially in long defensive standoffs.
    const prev = t.action,
      fire = !!act.fire;
    if (
      !Object.is(x, prev.x) ||
      !Object.is(y, prev.y) ||
      !Object.is(desired, prev.desired) ||
      fire !== prev.fire
    )
      t.action = { x, y, desired, fire };
  }
  turn(t) {
    const a = t.action.desired - t.angle,
      d = Math.atan2(Math.sin(a), Math.cos(a));
    t.angle += clamp(d, -DT * TURN, DT * TURN);
    t.angle = Math.atan2(Math.sin(t.angle), Math.cos(t.angle));
    if (t.action.fire && t.cd <= 0) {
      const type = t.special || 'ball',
        angle = t.angle;
      const path = this.map.trace(t, angle, type === 'beam' ? 45 : 23, BOUNCES);
      t.special = '';
      t.readyFrame = this.frame + COOLDOWN;
      t.cd = COOLDOWN / HZ;
      this.effect('flash', t, t.id, 0.16, { angle });
      const bid = this.shots.length + 1;
      this.shots.push({
        bid,
        id: t.id,
        type,
        frame: this.frame,
        angle,
        points: [[this.frame, t.x, t.y]],
        end: 'active',
        victim: -1,
      });
      this.balls.push({ id: t.id, bid, s: 0, path, type, x: t.x, y: t.y, age: 0 });
    }
  }
  walk(t) {
    // 圆形碰撞体 + 有端点的墙段。只消除挤入墙内的法向位移，保留切向移动。
    const a = t.action,
      oldX = t.x,
      oldY = t.y,
      r = RADIUS + WALL;
    let x = oldX + a.x * SPEED * DT,
      y = oldY + a.y * SPEED * DT;
    const push = (u, v) => {
      const dx = x - u,
        dy = y - v,
        d = dx * dx + dy * dy;
      if (d >= r * r || d < 1e-14) return;
      const k = r / Math.sqrt(d) - 1;
      x += dx * k;
      y += dy * k;
    };
    const left = Math.max(0, Math.floor(x - r)),
      right = Math.min(W - 1, Math.floor(x + r));
    const top = Math.max(0, Math.floor(y - r)),
      bottom = Math.min(H - 1, Math.floor(y + r));
    for (let pass = 0; pass < 3; pass++) {
      for (let u = left; u <= right + 1; u++)
        for (let v = top; v <= bottom; v++) if (this.map.vertical[v][u]) push(u, clamp(y, v, v + 1));
      for (let v = top; v <= bottom + 1; v++)
        for (let u = left; u <= right; u++) if (this.map.horizontal[v][u]) push(clamp(x, u, u + 1), v);
    }
    const moved = Math.hypot(x - oldX, y - oldY);
    const k = moved > SPEED * DT ? (SPEED * DT) / moved : 1;
    t.vx = (x - oldX) * k * HZ;
    t.vy = (y - oldY) * k * HZ;
    t.x = oldX + t.vx * DT;
    t.y = oldY + t.vy * DT;
    if (moved > 1e-5) t.body = Math.atan2(t.vy, t.vx);
  }
  collect(alive) {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const p = this.items[i];
      const t = alive.reduce((a, b) => (dist(a, p) <= dist(b, p) ? a : b));
      if (dist(p, t) < 0.36) {
        if (p.type === 'shield') t.shield = true;
        else t.special = p.type;
        this.items.splice(i, 1);
        this.record('pick', t.id, -1, p.type);
        this.effect('pick', p, t.id, 0.44);
      }
    }
  }
  hit(b, t) {
    if (t.shield) {
      t.shield = false;
      this.record('block', t.id, b.id, b.type, b.bid);
      this.effect('block', t, t.id, 0.44);
    } else if (b.type === 'ice') {
      t.freeze = 1.8;
      this.record('freeze', b.id, t.id, b.type, b.bid);
      this.effect('ice', t, t.id, 0.45);
    } else {
      t.hp = b.type === 'beam' ? 0 : t.hp - 1;
      if (t.hp > 0) {
        this.record('hit', b.id, t.id, b.type, b.bid);
        this.effect('hit', t, t.id, 0.32);
        return;
      }
      t.alive = false;
      this.tanks[b.id].kills++;
      this.record('out', b.id, t.id, b.type, b.bid);
      this.effect('out', t, t.id, 0.68);
    }
  }
  contact(t, b, until) {
    if (b.type === 'beam') return crossing(t, b.path, b.s, until);
    // 两边都在移动。逐段检测这一帧里的相对位移，包含本帧的墙角反弹。
    for (const q of b.path) {
      const a = Math.max(q.start, b.s),
        z = Math.min(q.end, until);
      if (z < a) continue;
      const dt = DT - (a - b.s) / BALL;
      const x = q.x + (a - q.start) * q.dx - t.x + t.vx * dt;
      const y = q.y + (a - q.start) * q.dy - t.y + t.vy * dt;
      const vx = q.dx - t.vx / BALL,
        vy = q.dy - t.vy / BALL;
      const c = x * x + y * y - (RADIUS + 0.055) ** 2;
      if (c < 0) return a;
      const rate = vx * vx + vy * vy,
        dot = x * vx + y * vy;
      const disc = dot * dot - rate * c;
      if (dot < 0 && disc > 0) {
        const d = (-dot - Math.sqrt(disc)) / rate;
        if (d >= 0 && a + d <= z) return a + d;
      }
    }
    return Infinity;
  }
  advance(b) {
    const laser = b.type === 'beam';
    const shot = this.shots[b.bid - 1];
    const elapsed = this.frame - shot.frame;
    b.age = elapsed / HZ;
    if (elapsed === 0 || (laser && elapsed < 15)) return true;
    const end = b.path[b.path.length - 1].end;
    let next = laser ? end : Math.min(end, b.s + BALL * DT);
    let victim = null,
      best = Infinity;
    for (const t of this.bySlot)
      if (t.alive && t.id !== b.id) {
        const z = this.contact(t, b, next);
        if (z < best) {
          best = z;
          victim = t;
        }
      }
    if (victim) next = best;
    if (laser) this.effect('beam', b, b.id, 0.48, { path: b.path, to: next });
    else
      for (const q of b.path)
        if (q.end > b.s && q.end <= next) {
          this.effect('bounce', { x: q.ex, y: q.ey }, b.id, 0.18);
        }
    for (const q of b.path)
      if (q.end > b.s && q.end < end && q.end <= next) {
        shot.points.push([laser ? this.frame : shot.frame + (q.end * HZ) / BALL, q.ex, q.ey]);
      }
    const moved = next - b.s;
    b.s = next;
    Object.assign(b, positionOn(b.path, next));
    if (victim || next >= end) {
      shot.points.push([this.frame, b.x, b.y]);
      shot.victim = victim ? victim.id : -1;
      shot.end = victim ? 'contact' : 'expired';
    }
    if (victim) this.hits.push({ b, victim, fraction: laser ? 0 : moved / (BALL * DT) });
    return !victim && next < end;
  }
  step(actions = {}, replay = null) {
    if (this.done) return;
    // 读同一份物理状态。决策全部返回以后才走下一帧。
    const alive = this.bySlot.filter((t) => t.alive);
    const row = [];
    for (const t of alive) {
      if (t.freeze > 0) {
        t.vx = t.vy = 0;
        continue;
      }
      if (replay) t.action = replay[t.id];
      else this.decide(t, actions[t.id]);
      row[t.id] = t.action;
    }
    if (!replay) {
      const prior = this.tape.at(-1);
      let repeat = prior?.length === row.length;
      for (let i = 0; repeat && i < row.length; i++) if (prior[i] !== row[i]) repeat = false;
      this.tape.push(repeat ? prior : row);
    }
    this.frame++;
    this.time = this.frame / HZ;
    this.fx = this.fx.filter((f) => this.time - f.start < f.duration);
    if (this.pickups && this.frame % (6 * HZ) === 0 && this.items.length < 3) {
      this.drop(['shield', 'beam', 'ice'][Math.floor(this.random() * 3)]);
    }
    for (const t of alive) {
      t.cd = Math.max(0, t.readyFrame - this.frame) / HZ;
    }
    for (const t of alive) if (!t.freeze) this.turn(t);
    for (const t of alive) if (!t.freeze) this.walk(t);
    for (const t of alive) t.freeze = t.freeze > DT + 1e-8 ? t.freeze - DT : 0;
    this.collect(alive);
    this.hits = [];
    this.balls = this.balls.filter((b) => this.advance(b));
    this.hits.sort((a, b) => a.fraction - b.fraction);
    for (const { b, victim } of this.hits) if (victim.alive) this.hit(b, victim);
    const survivors = alive.filter((t) => t.alive);
    if (this.frame % 6 === 0) this.sample();
    if (survivors.length <= 1 || (this.limit > 0 && this.frame >= this.limit * HZ)) {
      this.endRound(
        survivors.length === 1 ? survivors[0].id : -1,
        survivors.length === 1 ? 'win' : survivors.length ? 'timeout' : 'mutual'
      );
    }
  }
  endRound(winner = -1, reason = 'manual') {
    if (this.done) return;
    this.reason = reason;
    this.done = true;
    this.winner = winner;
    for (const b of this.balls) {
      const shot = this.shots[b.bid - 1];
      shot.end = 'stopped';
      shot.points.push([this.frame, b.x, b.y]);
    }
    if (this.frame % 6) this.sample();
    this.record('finish', this.winner);
  }
}
