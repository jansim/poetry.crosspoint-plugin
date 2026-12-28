// Draws a small ornament to end a poem with, after those of printed books: flourishes
// of a pen, vines and printers' flowers. Each poem gets a variant of its own, at random
// but always the same one. Like the cover it is a PNG in pure black and white; the
// reader shows it in the middle of the line, pixel by pixel.
(function (root) {
  'use strict';
  const WIDTH = 161, HEIGHT = 33;   // odd, so that there is a middle pixel
  const FINE = 4;                   // it is drawn this much larger, then reduced

  // All of it is strokes of a pen whose width changes on the way, as lists of dots. x is
  // the distance from the middle, as the left half mirrors the right one; y goes down.
  function createPen() {
    const dots = [];
    const dot = (x, y, r, white = false) => { dots.push({ x, y, r, white }); };
    // From x, y in the direction angle. bend is how much it turns per pixel, from its start
    // to its end: the higher the power, the later it curls up. width(t), for t from 0 to
    // 1, is that of the line. Returns where it is at t.
    function stroke({ x, y, angle, length, bend: [from, to], power = 1, width }) {
      const steps = Math.ceil(length * FINE), way = [];
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        dot(x, y, width(t) / 2);
        way.push({ x, y, angle });
        angle += (from + (to - from) * t ** power) / FINE;
        x += Math.cos(angle) / FINE;
        y += Math.sin(angle) / FINE;
      }
      return (t) => way[Math.round(t * steps)];
    }
    // A line that swells, and ends in a curl with a drop of ink.
    function curl(options, thick = 2.6, drop = 1.7) {
      const at = stroke({ power: 3, width: t => 0.9 + (thick - 0.9) * Math.sin(Math.PI * Math.min(1, t * 1.25)) ** 2, ...options }), end = at(1);
      dot(end.x, end.y, drop);
      return at;
    }
    // A pointed leaf.
    const leaf = (x, y, angle, length, half, bend = 0) =>
      stroke({ x, y, angle, length, bend: [bend, bend], width: t => 0.6 + 2 * half * Math.sin(Math.PI * t ** 0.75) });
    function flower(x, y, r, petals, turn = -Math.PI / 2) {
      for (let i = 0; i < petals; i++) {
        const angle = turn + i * 2 * Math.PI / petals;
        stroke({ x: x + Math.cos(angle) * r * 0.2, y: y + Math.sin(angle) * r * 0.2, angle, length: r * 0.72, bend: [0, 0], width: t => 0.5 + r * 2.3 / petals * Math.sin(Math.PI * t ** 1.6 * 0.86) });
      }
      dot(x, y, r * 0.3, true);
      dot(x, y, r * 0.17);
    }
    // With sides that curve in, like a star of four points.
    function lozenge(x, y, wide, high) {
      for (let i = -wide; i <= wide; i += 1 / FINE) {
        const half = high * (1 - Math.abs(i) / wide) ** 1.35;
        stroke({ x: x + i, y: y - half, angle: Math.PI / 2, length: 2 * half, bend: [0, 0], width: () => 0.5 });
      }
    }
    return { dots, dot, stroke, curl, leaf, flower, lozenge };
  }

  const KINDS = {
    flourishes(pen, random, pick) {
      const up = pick(-1, 1), long = 58 + random(12);
      const at = pen.curl({ x: 7, y: up * 2, angle: up * 0.5, length: long, bend: [-up * 0.028, -up * (0.30 + random(8) / 100)] }, 3);
      const from = at(0.34 + random(8) / 100);
      pen.curl({ ...from, angle: from.angle + up * 0.25, length: 26 + random(8), bend: [up * 0.02, up * 0.42] }, 2.4, 1.5);
      pen.curl({ x: 7, y: up * 2, angle: -up * 0.9, length: 22 + random(6), bend: [up * 0.02, up * 0.45] }, 2.2, 1.5);
      pick(() => pen.lozenge(0, 0, 3.5, 5), () => pen.flower(0, 0, 6.5, 6), () => { pen.dot(0, 0, 2.4); pen.dot(0, -up * 7, 1.4); })();
    },
    leaves(pen, random, pick) {
      const up = pick(-1, 1), long = 66 + random(10);
      const at = pen.curl({ x: 5, y: 0, angle: up * 0.55, length: long, bend: [-up * 0.035, up * (0.20 + random(8) / 100)], power: 1.7 }, 1.6, 1.5);
      const leaves = 4 + random(2);
      for (let i = 0; i < leaves; i++) {
        const t = 0.1 + i * 0.62 / leaves, p = at(t), side = i % 2 ? up : -up, length = 13 - i * 1.3;
        pen.leaf(p.x, p.y, p.angle + side * 0.75, length, length / 4.6, -side * 0.05);
      }
      pick(() => pen.flower(0, 0, 7, 5, up * Math.PI / 2), () => { pen.dot(0, 0, 2.2); pen.dot(0, up * 6, 1.3); }, () => pen.leaf(0, up * 7, -up * Math.PI / 2, 15, 3.2))();
    },
    flowers(pen, random, pick) {   // a garland from a large flower to small ones
      const up = pick(-1, 1), size = 10 + random(3), x = size + 3, long = 42 + random(7);
      pen.flower(0, 0, size, pick(5, 6, 8));
      const at = pen.stroke({ x, y: 0, angle: up * 0.55, length: long, bend: [-up * 0.026, -up * 0.026], width: t => 1 + 1.4 * Math.sin(Math.PI * t) ** 2 });
      const end = at(1), low = at(0.12), high = at(0.5), late = at(0.72);
      pen.leaf(low.x, low.y, low.angle - up * 1.1, 11, 2.3, up * 0.06);
      pick(() => pen.curl({ ...high, angle: high.angle + up * 0.5, length: 20 + random(5), bend: [up * 0.03, -up * 0.5] }, 2, 1.4),
        () => pen.leaf(high.x, high.y, high.angle + up * 0.8, 11, 2.4, -up * 0.06))();
      pen.leaf(late.x, late.y, late.angle - up * 0.9, 9, 2, up * 0.06);
      pick(() => pen.flower(end.x + 6, end.y - up * 2, 6.5, 5), () => pen.flower(end.x + 6, end.y - up * 2, 6.5, 6))();
    },
  };

  // The dots and their mirror image as rows of pixels, true for black. x = 0 is in the middle
  // of the picture, and y = 0 at top; both are in pixels after they are multiplied by scale,
  // and x by stretch too, which leaves the lines as thick as they are.
  function ink(dots, wide, high, scale = 1, top = 0, stretch = 1) {
    const width = wide * FINE, height = high * FINE, fine = new Uint8Array(width * height);
    for (const { x, y, r, white } of dots) {
      const cy = (top + y * scale) * FINE, R = r * scale * FINE;
      for (const side of [-1, 1]) {
        const cx = width / 2 + side * x * scale * stretch * FINE;
        for (let j = Math.max(0, Math.floor(cy - R)); j < Math.min(height, cy + R); j++) {
          const half = Math.sqrt(R * R - (j + 0.5 - cy) ** 2);   // NaN beyond the dot, which fills nothing
          const from = Math.max(0, Math.ceil(cx - half - 0.5)), to = Math.min(width, Math.floor(cx + half - 0.5) + 1);
          if (from < to) fine.fill(white ? 0 : 1, j * width + from, j * width + to);
        }
      }
    }
    return Array.from({ length: high }, (_, y) => Array.from({ length: wide }, (_, x) => {
      let n = 0;
      for (let j = 0; j < FINE; j++) for (let i = 0; i < FINE; i++) n += fine[(y * FINE + j) * width + x * FINE + i];
      return n >= FINE * FINE * 0.45;
    }));
  }

  // The ornament as rows of pixels.
  function draw(kind, random) {
    const pen = createPen(), pick = (...choices) => choices[random(choices.length)];
    KINDS[kind](pen, random, pick);
    const { dots } = pen, edge = (f) => Math.max(...dots.map(f));
    const top = -edge(d => d.r - d.y), bottom = edge(d => d.y + d.r), middle = (top + bottom) / 2;
    const scale = Math.min(1, (WIDTH - 1) / 2 / edge(d => d.x + d.r), (HEIGHT - 1) / (bottom - top));
    return ink(dots, WIDTH, HEIGHT, scale, HEIGHT / 2 - middle * scale);
  }

  // The seed decides which one. crc32 comes from epub.js, as for the cover.
  function drawOrnament(kind, seed, crc32) {
    const random = (n) => {   // 0 to n - 1
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return Math.floor(seed / 2 ** 32 * n);
    };
    const kinds = Object.keys(KINDS), row = Math.ceil(WIDTH / 8) + 1;
    const pixels = new Uint8Array(row * HEIGHT).fill(255);   // a filter byte, then 8 pixels to a byte
    draw(kind === 'mixed' ? kinds[random(kinds.length)] : kind, random).forEach((line, y) => {
      pixels[y * row] = 0;
      line.forEach((black, x) => { if (black) pixels[y * row + 1 + (x >> 3)] &= ~(0x80 >> (x & 7)); });
    });

    let a = 1, b = 0;
    for (const p of pixels) { a = (a + p) % 65521; b = (b + a) % 65521; }
    const u32 = (n) => [n >>> 24, n >>> 16 & 255, n >>> 8 & 255, n & 255], size = pixels.length;
    const chunk = (type, data) => {
      const body = [...type].map(c => c.charCodeAt(0)).concat(data);
      return [...u32(data.length), ...body, ...u32(crc32(body))];
    };
    return new Uint8Array([
      0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A,
      ...chunk('IHDR', [...u32(WIDTH), ...u32(HEIGHT), 1, 0, 0, 0, 0]),
      ...chunk('IDAT', [0x78, 0x01, 1, size & 255, size >> 8, ~size & 255, ~size >> 8 & 255, ...pixels, ...u32((b << 16 | a) >>> 0)]),
      ...chunk('IEND', []),
    ]);
  }

  // The one with a number from 0, the same in every book, for books in which poems share
  // them. A mix has each kind in turn.
  function drawNumbered(kind, n, crc32) {
    const kinds = Object.keys(KINDS);
    return drawOrnament(kind === 'mixed' ? kinds[n % kinds.length] : kind, crc32([...`ornament ${n}`].map(c => c.charCodeAt(0))), crc32);
  }

  // What can be chosen, with labels for a list.
  drawOrnament.CHOICES = { none: 'None', flourishes: 'Flourishes', leaves: 'Leaves', flowers: 'Flowers', mixed: 'A mix of these' };
  Object.assign(drawOrnament, { createPen, ink, drawNumbered });   // the first two are for the covers
  root.poetryOrnament = drawOrnament;
})(self);
