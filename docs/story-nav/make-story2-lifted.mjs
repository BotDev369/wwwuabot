// Кадр 2 піднятий вище: сюжет (люди за столом) відходить від нижнього тексту.
// Зображення зсувається вгору на LIFT, а знизу додається те саме поле, що вже
// є в кадрі, — плавний перехід у #a06239, як робили для країв.
// Запуск: node docs/story-nav/make-story2-lifted.mjs [вихід]
import sharp from "sharp";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../..");
const SRC = path.join(root, "web-platform-dev/public/media/story-communities.jpg");
const OUT = process.argv[2] || path.join(here, "story2-lifted.jpg");
const W = 752,
  H = 1392,
  LIFT = 120;

const field = "#a06239";
const { data, info } = await sharp(SRC).raw().toBuffer({ resolveWithObject: true });
const C = info.channels;

// Смуга під сюжетом: продовжуємо останній рядок самого кадру — він уже
// зливається з полем, тож стику між сюжетом і доданою смугою не виникає.
const srcRow = H - 1;
const band = Buffer.alloc(LIFT * W * C);
for (let y = 0; y < LIFT; y++) {
  const k = y / (LIFT - 1);
  const e = k * k * (3 - 2 * k);
  for (let x = 0; x < W; x++) {
    const s = (srcRow * W + x) * C;
    const d = (y * W + x) * C;
    for (let c = 0; c < 3; c++)
      band[d + c] = Math.round(data[s + c] * (1 - e) + [0xa0, 0x62, 0x39][c] * e);
    if (C === 4) band[d + 3] = 255;
  }
}
const shifted = await sharp(data, { raw: { width: W, height: H, channels: C } })
  .extract({ left: 0, top: LIFT, width: W, height: H - LIFT })
  .png()
  .toBuffer();
const bandImg = await sharp(band, { raw: { width: W, height: LIFT, channels: C } })
  .png()
  .toBuffer();
await sharp({
  create: { width: W, height: H, channels: 3, background: field },
})
  .composite([
    { input: shifted, top: 0, left: 0 },
    { input: bandImg, top: H - LIFT, left: 0 },
  ])
  .jpeg({ quality: 95, chromaSubsampling: "4:4:4", mozjpeg: true })
  .toFile(OUT);
console.log("written", OUT);
