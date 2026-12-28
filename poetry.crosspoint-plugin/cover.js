// Draws the cover of a book: its title, subtitle and poet below the moon as it was when the book was
// made, with stars that differ from book to book and, on some, a shooting star. It
// is a PNG in pure black and white, at the size of the reader's screen, so nothing
// needs dithering or scaling on e-ink. Instead of the night sky, it can also have the
// ornaments of frame.js around the title, in black on white.
(function (root) {
  'use strict';
  // The readers, by the names that they give themselves, and the size of their screens.
  const READERS = {
    xteink_x4: { name: 'Xteink X4', screen: [480, 800] },
    xteink_x4_classic: { name: 'Xteink X4 Classic', screen: [480, 800] },
    xteink_x4_pro: { name: 'Xteink X4 Pro', screen: [480, 800] },
    xteink_x3: { name: 'Xteink X3', screen: [528, 792] },
  };
  const SCREEN = READERS.xteink_x4.screen;   // positions and sizes below are for this one
  const MOON = { y: 325, r: 115 };
  const STARS = 45;
  const TITLE = { y: 610, width: 400, lines: 3, size: 54, height: 320 };   // y of its middle; size is the largest, and height is what a subtitle may fill

  // How far the moon is ahead of the sun, in degrees: 0 is new, 90 the first
  // quarter, 180 full. The mean motion and its largest corrections (Meeus,
  // Astronomical Algorithms, chapter 48), good to about a degree or two hours.
  function moonPhase(date) {
    const t = (date / 86400000 - 10957.5) / 36525, sin = (degrees) => Math.sin(degrees * Math.PI / 180);
    const d = 297.8502 + 445267.1114 * t, sun = 357.5291 + 35999.0503 * t, moon = 134.9634 + 477198.8675 * t;
    const phase = d + 6.289 * sin(moon) - 2.1 * sin(sun) + 1.274 * sin(2 * d - moon) + 0.658 * sin(2 * d);
    return (phase % 360 + 360) % 360;
  }

  // The title, subtitle and author, as a test for the pixels they cover, and their extent.
  function setText({ title, subtitle, author }, { y: middle, width: most, lines: rows, size, height: high }, [WIDTH, HEIGHT]) {
    const place = { y: middle * HEIGHT / SCREEN[1], width: most * WIDTH / SCREEN[0], lines: rows, size };
    const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    c.canvas.width = WIDTH;
    c.canvas.height = HEIGHT;
    c.fillStyle = '#fff';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    const wrap = (text, style, size, most) => {   // the largest size, up to this one, that fits
      for (;; size -= 2) {
        c.font = `${style} ${size}px Georgia, serif`;
        const lines = [];
        for (const word of text.split(' ')) {
          const longer = lines.length ? `${lines[lines.length - 1]} ${word}` : word;
          if (lines.length && c.measureText(longer).width <= place.width) lines[lines.length - 1] = longer;
          else lines.push(word);
        }
        const width = Math.max(...lines.map(l => c.measureText(l).width));
        if (size <= 18 || (lines.length <= most && width <= place.width)) return lines.slice(0, most).map(text => ({ text, width, font: c.font, height: size * 1.25 }));
      }
    };
    const compose = (size) => {
      const small = Math.round(size * 0.6), below = author ? wrap(author, 'italic', small, 2) : [];
      if (!subtitle) return [...wrap(title, 'bold', size, place.lines), ...below];
      // close to the author, as it may lead up to the name: "the selected poems of"
      const gap = (part) => ({ text: '', width: 0, height: size * part });
      return [...wrap(title, 'bold', size, place.lines), gap(0.25), ...wrap(subtitle, 'normal', Math.round(size * 0.52), 3), ...(author ? [gap(0.1), ...below] : [])];
    };
    const heightOf = (lines) => lines.reduce((n, l) => n + l.height, 0);
    let lines = compose(place.size);
    for (let size = place.size - 2; subtitle && size >= 24 && heightOf(lines) > high * HEIGHT / SCREEN[1]; size -= 2) lines = compose(size);
    const height = heightOf(lines), top = place.y - height / 2, width = Math.max(...lines.map(l => l.width));
    let y = top;
    for (const l of lines) {
      if (l.font) c.font = l.font;
      c.fillText(l.text, WIDTH / 2, y + l.height / 2);
      y += l.height;
    }
    const { data } = c.getImageData(0, 0, WIDTH, HEIGHT);
    return {
      covers: (x, y) => data[(y * WIDTH + x) * 4 + 3] > 127,
      isNear: (x, y) => Math.abs(x - WIDTH / 2) < width / 2 + 25 && Math.abs(y - place.y) < height / 2 + 20,
    };
  }

  // Rows of white pixels as a PNG in black and white. isWhite is called with x and y.
  function toPng([width, height], isWhite, crc32) {
    const row = Math.ceil(width / 8) + 1, pixels = new Uint8Array(row * height);   // a filter byte, then 8 pixels to a byte
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (isWhite(x, y)) pixels[y * row + 1 + (x >> 3)] |= 0x80 >> (x & 7);
    let a = 1, b = 0;
    for (const p of pixels) { a = (a + p) % 65521; b = (b + a) % 65521; }

    const u32 = (n) => [n >>> 24, n >>> 16 & 255, n >>> 8 & 255, n & 255];
    const chunk = (type, data) => {
      const body = [...type].map(c => c.charCodeAt(0)).concat(data);
      return [...u32(data.length), ...body, ...u32(crc32(body))];
    };
    const size = pixels.length;   // below 64 KB, so it fits one uncompressed block
    return new Uint8Array([
      0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A,
      ...chunk('IHDR', [...u32(width), ...u32(height), 1, 0, 0, 0, 0]),
      ...chunk('IDAT', [0x78, 0x01, 1, size & 255, size >> 8, ~size & 255, ~size >> 8 & 255, ...pixels, ...u32((b << 16 | a) >>> 0)]),
      ...chunk('IEND', []),
    ]);
  }

  // The seed decides about the stars or the details of the ornaments. design is one of
  // CHOICES, and screen the width and height to draw it for. crc32 comes from epub.js, which needs it for the ZIP file too.
  function drawCover({ title, subtitle = '', author, seed, date, design = 'moon', screen = SCREEN }, crc32) {
    const random = (n) => {   // 0 to n - 1
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return Math.floor(seed / 2 ** 32 * n);
    };
    const [WIDTH, HEIGHT] = screen, white = new Uint8Array(WIDTH * HEIGHT);
    const draw = (cx, cy, r, isWhite) => {
      for (let y = -r; y <= r; y++) {
        for (let x = -r; x <= r; x++) if (isWhite(x, y)) white[(cy + y) * WIDTH + cx + x] = 1;
      }
    };

    if (design === 'moon') drawSky();
    else drawPage();

    function drawPage() {
      const frame = root.poetryFrame(design, random, screen), text = setText({ title, subtitle, author }, root.poetryFrame.TITLE[design], screen);
      for (let y = 0; y < HEIGHT; y++) for (let x = 0; x < WIDTH; x++) if (!frame[y][x] && !text.covers(x, y)) draw(x, y, 0, () => true);
    }

    function drawSky() {
      const moon = { x: WIDTH / 2, y: Math.round(MOON.y * HEIGHT / SCREEN[1]), r: MOON.r };
      // as seen from the northern half of the Earth, so a waxing moon is lit on the right
      const phase = moonPhase(date), edge = Math.cos(phase * Math.PI / 180), isNew = edge > 0.97;
      draw(moon.x, moon.y, moon.r, (x, y) => {
        const half = Math.sqrt(moon.r ** 2 - y * y);   // width of the disc here
        if (isNew) return x * x + y * y <= moon.r ** 2 && x * x + y * y > (moon.r - 2) ** 2;   // an outline
        return Math.abs(x) <= half && (phase <= 180 ? x >= edge * half : x <= -edge * half);
      });

      const text = setText({ title, subtitle, author }, TITLE, screen);
      for (let y = 0; y < HEIGHT; y++) for (let x = 0; x < WIDTH; x++) if (text.covers(x, y)) draw(x, y, 0, () => true);

      for (let i = 0; i < STARS; i++) {
        const x = 20 + random(WIDTH - 40), y = 20 + random(HEIGHT - 40);
        if (Math.hypot(x - moon.x, y - moon.y) < moon.r + 25 || text.isNear(x, y)) continue;   // also not on its dark side
        if (i < 7) draw(x, y, 14, (dx, dy) => Math.sqrt(Math.abs(dx)) + Math.sqrt(Math.abs(dy)) <= Math.sqrt(14));   // four points
        else { const r = 1 + random(3); draw(x, y, r, (dx, dy) => dx * dx + dy * dy <= r * r); }
      }

      if (random(4) === 0) {   // a shooting star, above the moon
        const left = 40 + random(WIDTH - 220), top = 40 + random(70), falls = random(2);
        for (let i = 0; i <= 140; i++) {   // from the tail to the head
          const r = Math.round(i / 45);
          draw(left + (falls ? i : 140 - i), top + (i >> 1), r, (dx, dy) => dx * dx + dy * dy <= r * r);
        }
      }
    }

    return toPng(screen, (x, y) => white[y * WIDTH + x], crc32);
  }

  // What can be chosen, with labels for a list.
  drawCover.CHOICES = { moon: 'Night sky', flourishes: 'Flourishes', leaves: 'Leaves', flowers: 'Flowers' };
  // The one of READERS with this name, however it is written, or undefined.
  const plain = (name) => String(name || '').toLowerCase().replace(/xteink|[^a-z0-9]/g, '');
  const findReader = (name) => Object.keys(READERS).find(id => plain(id) === plain(name));
  Object.assign(drawCover, { READERS, findReader, toPng });
  root.poetryCover = drawCover;
})(self);
