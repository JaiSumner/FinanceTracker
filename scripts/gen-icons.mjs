// Generates the PWA icons as PNGs with no external dependencies.
// Draws a deep-ink-navy rounded square with a rising green bar chart and an
// amber marker — matching the app's visual identity. Run: node scripts/gen-icons.mjs
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const outDir = join(__dirname, '..', 'public', 'icons');
mkdirSync(outDir, { recursive: true });

const hex = (h) => [
  parseInt(h.slice(1, 3), 16),
  parseInt(h.slice(3, 5), 16),
  parseInt(h.slice(5, 7), 16),
];
const NAVY = hex('#0b1220');
const NAVY_EDGE = hex('#141d33');
const GREEN = hex('#2fb67c');
const AMBER = hex('#f5a524');

function crc32(buf) {
  let c = ~0;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const body = Buffer.concat([typeBuf, data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}

function drawIcon(size, maskable) {
  const px = Buffer.alloc(size * size * 4);
  const pad = maskable ? Math.round(size * 0.12) : 0; // safe zone for maskable
  const inner = size - pad * 2;
  const radius = maskable ? size / 2 : size * 0.22;
  const cx = size / 2;
  const cy = size / 2;

  const set = (x, y, [r, g, b], a = 255) => {
    const i = (y * size + x) * 4;
    px[i] = r; px[i + 1] = g; px[i + 2] = b; px[i + 3] = a;
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // rounded-rect / circle mask via corner distance
      let inside = true;
      if (!maskable) {
        const rx = Math.min(x, size - 1 - x);
        const ry = Math.min(y, size - 1 - y);
        if (rx < radius && ry < radius) {
          const dx = radius - rx;
          const dy = radius - ry;
          inside = dx * dx + dy * dy <= radius * radius;
        }
      }
      if (!inside) { set(x, y, [0, 0, 0], 0); continue; }
      // subtle vertical gradient background
      const t = y / size;
      const bg = NAVY.map((v, k) => Math.round(v + (NAVY_EDGE[k] - v) * t * 0.7));
      set(x, y, bg);
    }
  }

  // bar chart: three rising bars in the inner region
  const bars = 3;
  const gap = Math.round(inner * 0.06);
  const barW = Math.round((inner - gap * (bars - 1)) / bars * 0.62);
  const baseY = pad + Math.round(inner * 0.78);
  const heights = [0.30, 0.5, 0.72];
  const groupW = bars * barW + (bars - 1) * gap;
  const startX = Math.round(cx - groupW / 2);
  for (let b = 0; b < bars; b++) {
    const h = Math.round(inner * heights[b]);
    const x0 = startX + b * (barW + gap);
    for (let x = x0; x < x0 + barW; x++) {
      for (let y = baseY - h; y < baseY; y++) {
        if (x >= 0 && x < size && y >= 0 && y < size) set(x, y, GREEN);
      }
    }
  }
  // amber marker dot above the tallest bar
  const dotR = Math.round(inner * 0.055);
  const dotX = startX + (bars - 1) * (barW + gap) + Math.round(barW / 2);
  const dotY = baseY - Math.round(inner * heights[bars - 1]) - dotR * 2;
  for (let y = -dotR; y <= dotR; y++) {
    for (let x = -dotR; x <= dotR; x++) {
      if (x * x + y * y <= dotR * dotR) {
        const px2 = dotX + x, py2 = dotY + y;
        if (px2 >= 0 && px2 < size && py2 >= 0 && py2 < size) set(px2, py2, AMBER);
      }
    }
  }

  // PNG encode
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0; // filter: none
    px.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // colour type RGBA
  const png = Buffer.concat([
    sig,
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
  return png;
}

writeFileSync(join(outDir, 'icon-192.png'), drawIcon(192, false));
writeFileSync(join(outDir, 'icon-512.png'), drawIcon(512, false));
writeFileSync(join(outDir, 'icon-512-maskable.png'), drawIcon(512, true));
console.log('Icons written to public/icons/');
