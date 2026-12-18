registerBot({
  name: '青柠',
  style: '道具优先',
  decide(s) {
    const e = s.direct || s.enemies[0],
      me = s.me;
    if (!e) return { fire: false };
    const p = s.items.find((i) => i.steps < (s.time < 16 ? 7 : 3)) || e;
    let x = p.waypoint.x - me.x,
      y = p.waypoint.y - me.y;
    if (s.threat < 0.24 && e.visible) {
      x = e.y - me.y;
      y = me.x - e.x;
    }
    return { move: { x: x * 5, y: y * 5 }, aim: e, fire: !!(e.visible || e.steps < 3) };
  },
});
