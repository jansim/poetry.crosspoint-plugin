// Draws a small ornament to end a poem with. Each poem gets one of its own, and
// always the same one. Like the cover it is a PNG in pure black and white; the reader
// shows it in the middle of the line, pixel by pixel.
(function (root) {
  'use strict';
  const WIDTH = 121, HEIGHT = 25;   // odd, so that there is a middle pixel

  // Shapes, as tests for the pixels they cover. x is the distance from the middle, so
  // what is drawn on one side is mirrored on the other; y is 0 in the middle.
  const dot = (cx, cy, r) => (x, y) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r + 0.5;
  const ring = (cx, cy, r) => (x, y) => Math.abs(Math.hypot(x - cx, y - cy) - r) <= 0.6;
  const star = (cx, cy, r) => (x, y) => Math.sqrt(Math.abs(x - cx)) + Math.sqrt(Math.abs(y - cy)) <= Math.sqrt(r) + 0.01;
  const diamond = (cx, cy, r) => (x, y) => Math.abs(x - cx) + Math.abs(y - cy) <= r;
  const frame = (cx, cy, r) => (x, y) => Math.abs(x - cx) + Math.abs(y - cy) === r;
  const taper = (from, to, half) => (x, y) => x >= from && x <= to && Math.abs(y) <= half * (to - x) / (to - from) + 0.5;
  const leaf = (cx, cy, angle, length, half) => (x, y) => {
    const u = (x - cx) * Math.cos(angle) + (y - cy) * Math.sin(angle), v = (y - cy) * Math.cos(angle) - (x - cx) * Math.sin(angle);
    return u >= 0 && u <= length && Math.abs(v) <= half * Math.sin(Math.PI * u / length) + 0.3;
  };

  const KINDS = {
    stars(random) {
      const shapes = [star(0, 0, 9 + random(4))];
      for (let x = 20 + random(4), r = 6 + random(2), big = random(2); x < 56 && r > 0; x += 9 + random(5), big = !big) {
        const y = random(7) - 3;
        shapes.push(big ? star(x, y, r) : dot(x, y, 1 + random(2) / 2));
        if (big) r -= 1 + random(2);
      }
      return shapes;
    },
    leaves(random) {
      const height = 2 + random(3), turn = random(2) ? 1 : -1, pace = 9 + random(3), end = 38 + random(14);
      const stem = (x) => turn * height * Math.sin(x / 9);
      const shapes = [
        random(2) ? dot(0, 0, 3) : diamond(0, 0, 4),
        (x, y) => x >= 6 && x <= end && Math.abs(y - stem(x)) <= 0.7,
        dot(end + 2, stem(end + 2), 1.5),
      ];
      for (let x = 9, side = turn; x < end - 3; x += pace, side = -side) {
        const length = 11 - x / 9;
        shapes.push(leaf(x, stem(x), side * (0.7 + random(3) / 10), length, length / 4));
      }
      return shapes;
    },
    lines(random) {
      const r = 5 + random(3), start = r + 5, end = 42 + random(17), at = start + 8 + random(10);
      const middle = [[diamond(0, 0, r)], [frame(0, 0, r + 1), diamond(0, 0, r - 4)], [ring(0, 0, r), dot(0, 0, 1.5)], [ring(0, 0, r), diamond(0, 0, r - 3)]][random(4)];
      const mark = [diamond(at, 0, 3), dot(at, 0, 2), diamond(at, 0, 4)][random(3)];
      return [...middle, taper(start, end, random(2)), mark];
    },
  };

  // The seed decides which one. crc32 comes from epub.js, as for the cover.
  function drawOrnament(kind, seed, crc32) {
    const random = (n) => {   // 0 to n - 1
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return Math.floor(seed / 2 ** 32 * n);
    };
    const kinds = Object.keys(KINDS), shapes = KINDS[kind === 'mixed' ? kinds[random(kinds.length)] : kind](random);
    const row = Math.ceil(WIDTH / 8) + 1, pixels = new Uint8Array(row * HEIGHT).fill(255);   // a filter byte, then 8 pixels to a byte
    for (let y = 0; y < HEIGHT; y++) {
      pixels[y * row] = 0;
      for (let x = 0; x < WIDTH; x++) {
        const fromMiddle = Math.abs(x - (WIDTH >> 1)), below = y - (HEIGHT >> 1);
        if (shapes.some(covers => covers(fromMiddle, below))) pixels[y * row + 1 + (x >> 3)] &= ~(0x80 >> (x & 7));
      }
    }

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

  // What can be chosen, with labels for a list.
  drawOrnament.CHOICES = { none: 'None', stars: 'Stars', leaves: 'Leaves', lines: 'Lines', mixed: 'A mix of these' };
  root.poetryOrnament = drawOrnament;
})(self);
