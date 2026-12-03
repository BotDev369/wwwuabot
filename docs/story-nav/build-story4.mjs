// Тло кадру-меню: тепле поле з бульбашками й колоссям, але **глибше** за
// згенероване — на скляних плитках мусить читатися білий текст. Краї
// зливаються з #a06239, як у решти кадрів, тож стику з шапкою й смугою немає.
// Запуск: node docs/story-nav/build-story4.mjs
import sharp from "sharp";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../..");
const SRC = path.join(here, "story4-bg.jpg");
const OUT = path.join(root, "web-platform-dev/public/media/story-menu.jpg");
const W = 752,
  H = 1392;
const FIELD = [0xa0, 0x62, 0x39];

const svg = (body) => Buffer.from(`<svg width="${W}" height="${H}">${body}</svg>`);

// Тепло й глибина: генерація віддала майже біле світло, а плиткам потрібне
// медове поле — тому приглушуємо яскравість і додаємо амброву тінь.
const amber = svg(
  `<defs><linearGradient id="a" x1="0" y1="0" x2="0.35" y2="1">` +
    `<stop offset="0" stop-color="#8a4c24" stop-opacity="0.62"/>` +
    `<stop offset="0.46" stop-color="#b0703f" stop-opacity="0.4"/>` +
    `<stop offset="1" stop-color="#6f3a1b" stop-opacity="0.68"/></linearGradient></defs>` +
    `<rect width="${W}" height="${H}" fill="url(#a)"/>`,
);
// Сонце: золота пляма над центральним блоком — те саме світло, що й на
// брендовому кадрі, тільки під склом.
const sun = svg(
  `<defs><radialGradient id="s" cx="50%" cy="34%" r="52%">` +
    `<stop offset="0" stop-color="#ffd79a" stop-opacity="0.5"/>` +
    `<stop offset="0.55" stop-color="#ffc178" stop-opacity="0.22"/>` +
    `<stop offset="1" stop-color="#ffb45f" stop-opacity="0"/></radialGradient></defs>` +
    `<rect width="${W}" height="${H}" fill="url(#s)" opacity="0.9"/>`,
);

const base = await sharp(SRC)
  .resize(W, H)
  .modulate({ brightness: 0.74, saturation: 1.22 })
  .composite([
    { input: amber, blend: "over" },
    { input: sun, blend: "screen" },
  ])
  .png()
  .toBuffer();

// Краї — в колір поля: верх коротший, низ довший, бо під кадром одразу йде
// смуга клієнта того самого кольору.
const { data, info } = await sharp(base).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const C = info.channels;
const FT_TOP = 120,
  FT_BOTTOM = 280;
for (let y = 0; y < H; y++) {
  let k = 0;
  if (y < FT_TOP) k = 1 - y / FT_TOP;
  else if (y > H - FT_BOTTOM) k = (y - (H - FT_BOTTOM)) / FT_BOTTOM;
  if (k <= 0) continue;
  const e = k * k * (3 - 2 * k);
  for (let x = 0; x < W; x++) {
    const i = (y * W + x) * C;
    for (let c = 0; c < 3; c++) {
      data[i + c] = Math.round(data[i + c] * (1 - e) + FIELD[c] * e);
    }
  }
}

await sharp(data, { raw: { width: W, height: H, channels: C } })
  .removeAlpha()
  .jpeg({ quality: 92, chromaSubsampling: "4:4:4", mozjpeg: true })
  .toFile(OUT);

const stats = await sharp(OUT).stats();
console.log("written", OUT, "mean", stats.channels.map((c) => c.mean.toFixed(1)).join("/"));
