// Draws the ornaments of a cover that matches those at the end of the poems: large
// flourishes, a wreath of leaves or a garland of flowers around the title, within rules.
// It uses the pen of ornament.js, and as there the left half mirrors the right one: x is
// the distance from the middle of the page. Each book gets details of its own.
(function (root) {
  'use strict';
  const WIDTH = 480, HEIGHT = 800, MIDDLE = HEIGHT / 2;
  const UP = -Math.PI / 2;

  function createTools(pen) {
    const { dots, dot } = pen;
    // Along point(t), for t from 0 to 1, at an even pace. Returns where it is at t.
    function trace(point, width) {
      const PARTS = 2000, points = Array.from({ length: PARTS + 1 }, (_, i) => point(i / PARTS)), far = [0], way = [];
      for (let i = 1; i <= PARTS; i++) far.push(far[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
      const steps = Math.ceil(far[PARTS] * 3);
      for (let i = 0, k = 1; i <= steps; i++) {
        const t = i / steps, at = t * far[PARTS];
        while (k < PARTS && far[k] < at) k++;
        const [x, y] = points[k - 1], dx = points[k][0] - x, dy = points[k][1] - y, part = (at - far[k - 1]) / (far[k] - far[k - 1]);
        dot(x + dx * part, y + dy * part, width(t) / 2);
        way.push({ x: x + dx * part, y: y + dy * part, angle: Math.atan2(dy, dx) });
      }
      return (t) => way[Math.round(t * steps)];
    }
    // A line that swells and winds up to a drop of ink, clockwise if side is 1. The larger
    // turns is, the more often it goes around; tight is the radius it ends with. Before, it
    // can bend the other way for the length of lead.
    function spiral({ x, y, angle, length, side, turns = 3.6, tight = 3, thick = 5, thin = 1.4, drop = 3.6, lead = 0, leadBend = 0 }) {
      const all = length + lead, steps = Math.ceil(all * 4), way = [];
      for (let i = 0; i <= steps; i++) {
        const t = i / steps, s = t * all;
        dot(x, y, (thin + (thick - thin) * Math.sin(Math.PI * Math.min(1, t * 1.15) ** 0.9) ** 2) / 2);
        way.push({ x, y, angle });
        angle += (s < lead ? -side * leadBend : side / ((all - s) / turns + tight)) / 4;
        x += Math.cos(angle) / 4;
        y += Math.sin(angle) / 4;
      }
      dot(x, y, drop);
      return (t) => way[Math.round(t * steps)];
    }
    // With a white edge around it, which sets it off from what is behind.
    function raised(draw, gap = 2.5) {
      const from = dots.length;
      draw();
      const own = dots.splice(from);
      for (const d of own) dots.push({ ...d, r: d.r + gap, white: true });
      for (const d of own) dots.push(d);
    }
    function leaf(x, y, angle, length, half, bend = 0) {
      raised(() => {
        const at = pen.stroke({ x, y, angle, length, bend: [bend, bend], width: t => 0.8 + 2 * half * Math.sin(Math.PI * t ** 0.8) ** 1.15 });
        for (let t = 0; t < 0.78; t += 0.004) { const p = at(t); dot(p.x, p.y, 0.95 - t * 0.48, true); }
      });
    }
    // Large ones have a second ring of petals.
    function bloom(x, y, r, petals) {
      const at = (angle, far) => [x + Math.cos(angle) * far, y + Math.sin(angle) * far];
      const ring = (r, turn) => {
        for (let i = 0; i < petals; i++) {
          const angle = turn + i * 2 * Math.PI / petals, wide = r * 1.95 * Math.sin(Math.PI / petals), [px, py] = at(angle, r * 0.1);
          raised(() => {
            pen.stroke({ x: px, y: py, angle, length: r * 0.9 - wide * 0.36, bend: [0, 0], width: t => 1 + wide * Math.sin(Math.PI * (0.05 + 0.6 * t ** 1.1)) });
            for (const side of [-1, 0, 1]) {   // its veins
              const [vx, vy] = at(angle + side * 0.13, r * 0.3), long = r * (side ? 0.38 : 0.46), to = angle + side * 0.24;
              for (let s = 0; s <= long; s += 1 / 3) dot(vx + Math.cos(to) * s, vy + Math.sin(to) * s, Math.max(0.75, r / 42) * (1 - s / long * 0.6), true);
            }
          }, Math.max(1.3, r / 26));
        }
      };
      raised(() => {
        const large = r > 34, heart = large ? r * 0.2 : r * 0.3;
        ring(r, UP);
        if (large) { dot(x, y, r * 0.5, true); ring(r * 0.56, UP + Math.PI / petals); }
        dot(x, y, heart + 1.5, true);
        dot(x, y, heart * 0.78);
        if (r > 20) for (let i = 0; i < 8; i++) dot(...at(UP + i * Math.PI / 4, heart * 0.48), 0.9, true);
        dot(x, y, r > 20 ? 1.1 : heart * 0.3, true);
      }, 3);
    }
    function berries({ x, y, angle }, side) {
      for (const [long, turn, r] of [[17, 1.2, 3.6], [25, 0.8, 3.2], [20, 0.35, 2.6]]) {
        const dx = Math.cos(angle + side * turn) * long, dy = Math.sin(angle + side * turn) * long;
        trace(t => [x + dx * t, y + dy * t], () => 1.4);
        dot(x + dx, y + dy, r);
      }
    }
    const tendril = (p, side) => spiral({ ...p, angle: p.angle + side * 0.45, length: 74, side, turns: 3.2, tight: 2.4, thick: 2.6, thin: 1.5, drop: 2.8 });
    // The lower half of the page as the upper one.
    function flip() { for (const d of dots.slice()) dots.push({ ...d, y: HEIGHT - d.y }); }
    function rules() {
      for (const [inset, width] of [[14, 3], [20.5, 1.2]]) {
        const x = WIDTH / 2 - inset, y = HEIGHT - inset;
        for (const [a, b, c, d] of [[0, inset, x, inset], [x, inset, x, y], [0, y, x, y]]) trace(t => [a + (c - a) * t, b + (d - b) * t], () => width);
      }
    }
    return { trace, spiral, leaf, bloom, berries, tendril, flip, rules };
  }

  const KINDS = {
    flourishes(pen, { spiral, bloom, flip, rules }, random, pick) {
      const at = spiral({ x: 5, y: 212, angle: -0.75, lead: 122, leadBend: 0.0085, length: 340 + random(12), side: -1, turns: 4.6, tight: 5, thick: 9, drop: 6.5 });
      const outer = at(0.2), inner = at(0.13);
      spiral({ ...outer, angle: outer.angle + 0.15, lead: 40, leadBend: 0.012, length: 180 + random(16), side: 1, turns: 4, tight: 4, thick: 6.5, drop: 4.5 });
      spiral({ ...inner, angle: inner.angle - 0.5, length: 190 + random(12), side: -1, turns: 3.7, tight: 4, thick: 6, drop: 4.5 });
      spiral({ x: 4, y: 216, angle: 0.5, length: 105, side: 1, turns: 3.3 });
      spiral({ x: 4, y: 52, angle: 0.55, lead: 50, leadBend: 0.012, length: 110, side: 1 });
      spiral({ x: 204, y: MIDDLE - 2, angle: UP - 0.12, lead: 60 + random(15), leadBend: 0.004, length: 105, side: -1, turns: 3.4 });   // beside the title
      pick(() => { pen.lozenge(0, 52, 6, 11); pen.lozenge(0, 212, 8, 15); }, () => { bloom(0, 53, 12, 6); bloom(0, 211, 16, 6); }, () => { bloom(0, 53, 12, 5); bloom(0, 211, 16, 5); })();
      pen.dot(0, 74, 3);
      pen.dot(0, 85, 2);
      flip();
      pen.lozenge(204, MIDDLE, 5, 12);
      rules();
    },
    leaves(pen, { trace, spiral, leaf, bloom, berries, tendril, rules }, random, pick) {
      const COUNT = 28, first = pick(0, 1), rhythm = pick(5, 7), power = 2 / 2.7;   // an ellipse with fuller corners
      const stem = () => trace(t => {
        const angle = Math.PI / 2 - t * 0.93 * Math.PI, c = Math.cos(angle), s = Math.sin(angle);
        return [182 * Math.abs(c) ** power + 4 * Math.sin(t * COUNT * Math.PI / 2), 410 + 322 * Math.sign(s) * Math.abs(s) ** power];
      }, t => 4.6 - 2.4 * t);
      const at = stem();
      for (let i = 0; i < COUNT; i++) {
        const p = at(0.05 + 0.93 * i / COUNT), side = (i + first) % 2 ? 1 : -1, length = 56 - 18 * i / COUNT;
        if (i % rhythm === 3) tendril(p, side);
        else if (i % rhythm === rhythm - 1 && i < COUNT - 1) berries(p, side);
        else leaf(p.x, p.y, p.angle + side * 0.8, length, length / 5.4, -side * 0.016);
      }
      stem();   // again, as the edges of the leaves cut it
      spiral({ ...at(1), lead: 14, leadBend: 0.03, length: 92, side: 1, turns: 3.5, tight: 2.6, thick: 3.4, thin: 2.2 });
      leaf(0, 734, UP, 48, 8);
      leaf(4, 734, -0.85, 42, 7, 0.01);
      bloom(0, 734, 19, pick(5, 6, 8));
      pen.lozenge(0, 66, 5, 11);
      rules();
    },
    flowers(pen, { trace, leaf, bloom, tendril, flip, rules }, random, pick) {
      const x = 158, y = 94, curls = pick(1, 3);   // of the large flower in the corner
      const stems = () => [
        trace(t => [x - t * x, y - 12 + 26 * Math.sin(t * Math.PI)], () => 2.6),
        trace(t => [186 + 7 * Math.sin(t * Math.PI * 3), y + 70 + t * (MIDDLE - y - 70)], () => 2.6),
      ];
      const [top, down] = stems();
      for (let i = 0; i < 4; i++) {
        const p = top(0.38 + i * 0.1), side = i % 2 ? 1 : -1;
        leaf(p.x, p.y, p.angle + side * 0.8, 32, 6.5, -side * 0.015);
      }
      for (let i = 0; i < 8; i++) {
        const p = down(0.16 + i * 0.096), side = i % 2 ? 1 : -1;
        if (i % 4 === curls) tendril(p, side);
        else leaf(p.x, p.y, p.angle + side * 0.8, 40 - i, 7.8 - i * 0.2, -side * 0.015);
      }
      stems();
      for (const [angle, length] of [[-2.55, 64], [3, 72], [1.85, 86], [-1.05, 50]]) leaf(x + 20 * Math.cos(angle), y + 20 * Math.sin(angle), angle, length, 11, 0.01);
      bloom(x, y, 50, pick(5, 6, 7));
      bloom(x - 60, y + 36, 21, 5);
      bloom(x + 27, y + 76, 25, pick(5, 6));
      bloom(0, 82, 31, pick(5, 6, 8));
      flip();
      bloom(186, MIDDLE, 20, 5);
      rules();
    },
  };

  // The ornaments as rows of pixels, true for black, and the space they leave for the
  // title: y is its middle. They are designed for 480 x 800 and stretched a little for other
  // screens. random(n) gives 0 to n - 1.
  function drawFrame(kind, random, [width, height]) {
    const pen = root.poetryOrnament.createPen();
    KINDS[kind](pen, createTools(pen), random, (...choices) => choices[random(choices.length)]);
    return root.poetryOrnament.ink(pen.dots, width, height, height / HEIGHT, 0, width / WIDTH * HEIGHT / height);
  }
  drawFrame.TITLE = {
    flourishes: { y: MIDDLE, width: 296, lines: 3, size: 46, height: 240 },
    leaves: { y: MIDDLE, width: 276, lines: 4, size: 46, height: 380 },
    flowers: { y: MIDDLE, width: 286, lines: 4, size: 46, height: 340 },
  };
  root.poetryFrame = drawFrame;
})(self);
