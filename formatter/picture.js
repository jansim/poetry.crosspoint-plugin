// Makes the cover a book came with fit the reader: as large as its screen, and in pure black
// and white. The reader does this too, but a picture that is not in black and white loses
// most of its shadows on its sleep screen.
(function (root) {
  'use strict';
  const LIGHT = [0.299, 0.587, 0.114];   // of red, green and blue

  // picture is {data, type}, as import.js finds it. Returns the same with `ending`, for
  // epub.js, or null if the browser cannot show it.
  async function fitPicture({ data, type }, [width, height], crc32) {
    const url = URL.createObjectURL(new Blob([data], { type })), img = new Image();
    try {
      img.src = url;
      await img.decode();
      const scale = Math.min(width / img.naturalWidth, height / img.naturalHeight);
      if (!Number.isFinite(scale)) return null;
      const w = Math.max(1, Math.round(img.naturalWidth * scale)), h = Math.max(1, Math.round(img.naturalHeight * scale));
      const c = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
      c.canvas.width = w;
      c.canvas.height = h;
      c.fillStyle = '#fff';   // below what is transparent
      c.fillRect(0, 0, w, h);
      c.imageSmoothingQuality = 'high';
      c.drawImage(img, 0, 0, w, h);
      const rgba = c.getImageData(0, 0, w, h).data;
      const light = Float32Array.from({ length: w * h }, (_, i) => LIGHT.reduce((sum, part, k) => sum + part * rgba[i * 4 + k], 0));

      // what is left of the screen is black or white, whichever is closer to the edges there
      let edge = 0;
      const n = w < width ? h : w;
      for (let i = 0; i < n; i++) edge += w < width ? light[i * w] + light[i * w + w - 1] : light[i] + light[(h - 1) * w + i];
      const around = edge / n / 2 > 127;

      for (let y = 0; y < h; y++) {   // Floyd-Steinberg: what a pixel is off by goes to the next ones
        for (let x = 0; x < w; x++) {
          const i = y * w + x, white = light[i] > 127.5, off = light[i] - (white ? 255 : 0);
          light[i] = white ? 1 : 0;
          if (x + 1 < w) light[i + 1] += off * 7 / 16;
          if (y + 1 < h) {
            if (x) light[i + w - 1] += off * 3 / 16;
            light[i + w] += off * 5 / 16;
            if (x + 1 < w) light[i + w + 1] += off / 16;
          }
        }
      }
      const left = (width - w) >> 1, top = (height - h) >> 1;
      const isWhite = (x, y) => (x < left || x >= left + w || y < top || y >= top + h ? around : light[(y - top) * w + x - left] === 1);
      return { ending: 'png', type: 'image/png', data: root.poetryCover.toPng([width, height], isWhite, crc32) };
    } catch (e) {
      return null;
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  root.fitPicture = fitPicture;
})(self);
