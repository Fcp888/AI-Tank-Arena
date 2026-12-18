registerBot({
  name: '赤焰',
  style: '主动追击',
  decide(s) {
    const e = s.direct || s.enemies[0],
      me = s.me;
    if (!e) return { fire: false };
    const item = s.items.find((p) => p.steps < 3);
    const p = item ? item.waypoint : e.visible ? e : e.waypoint;
    let x = p.x - me.x,
      y = p.y - me.y;
    if (e.visible && !item && e.dist < 1.6) {
      [x, y] = [-y, x];
    }
    const a = Math.atan2(e.y - me.y, e.x - me.x);
    return {
      move: { x: x * 6, y: y * 6 },
      aim: e,
      fire: Boolean(e.visible && Math.cos(me.angle - a) > 0.99),
    };
  },
});
