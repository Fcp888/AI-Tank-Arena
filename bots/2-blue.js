registerBot({
  name: '蓝闪',
  style: '闪避游走',
  decide(s) {
    const e = s.direct || s.enemies[0],
      me = s.me;
    if (!e) return { fire: false };
    let x = e.waypoint.x - me.x,
      y = e.waypoint.y - me.y;
    const dx = e.x - me.x,
      dy = e.y - me.y;
    const dir = Math.floor(s.time * 1.35) % 2 ? 1 : -1;
    if (e.visible && e.dist < 3.7) {
      x = dx * (e.dist - 2.5) * 0.3 - dy * dir;
      y = dy * (e.dist - 2.5) * 0.3 + dx * dir;
    }
    if (s.threat < 0.32) {
      const b = s.balls.find((b) => b.id !== me.id && Math.hypot(b.x - me.x, b.y - me.y) < 2.1);
      if (b) {
        x = -dir * b.vy;
        y = dir * b.vx;
      }
    }
    return {
      move: { x: x * 4, y: y * 4 },
      aim: e,
      fire: Boolean(e.visible && Math.cos(me.angle - Math.atan2(dy, dx)) > 0.975),
    };
  },
});
