registerBot({
  name: '紫电',
  style: '侧向压制',
  decide(s) {
    const e = s.direct || s.enemies[0],
      me = s.me;
    if (!e) return { fire: false };
    const p = s.items.find((p) => p.type === 'beam' && p.steps < 6) || e;
    let x = p.waypoint.x - me.x,
      y = p.waypoint.y - me.y;
    const side = Math.sin(s.time * 3.8);
    if (e.visible) {
      x = e.x - me.x;
      y = e.y - me.y;
      [x, y] = [x * 0.45 - side * y, y * 0.45 + side * x];
    }
    return {
      move: { x: x * 4, y: y * 4 },
      aim: e,
      fire: Boolean(e.visible || (e.steps < 6 && s.random() < 0.013)),
    };
  },
});
