// Складання кадру 3: фон + HTML-фрагменти екранів → story-create.jpg
// Запуск з кореня репо: node docs/story-create/build.mjs
import { chromium } from "playwright";
import sharp from "sharp";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "../..");
const OUT = path.join(root, "web-platform-dev/public/media/story-create.jpg");
const B = [0xa0, 0x62, 0x39]; // колір поля, як у кадрів 1 і 2
const WARM = [86, 48, 26],
  T = 60,
  FLOOR = 46;
const BRIGHTNESS = 1.02,
  SATURATION = 1.1;
const W = 752,
  H = 1392;

const lum = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

// 1. плашки без фону
const browser = await chromium.launch({
  executablePath: path.join(
    process.env.HOME,
    ".cache/ms-playwright/chromium-1248/chrome-linux64/chrome",
  ),
  args: ["--no-sandbox", "--disable-gpu", "--allow-file-access-from-files"],
});
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 2 });
await page.goto(`file://${path.join(here, "story3.html")}?v=b&plates=1`, { waitUntil: "load" });
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(400);
await page.screenshot({ path: "/tmp/story3-plates.png", omitBackground: true });
await browser.close();
const plates = await sharp("/tmp/story3-plates.png").resize(W, H).png().toBuffer();

// 2. фон: тепліше й світліше, плюс світло знизу, щоб низ не був каламутним
const glow = Buffer.from(
  `<svg width="${W}" height="${H}"><defs><radialGradient id="g" cx="50%" cy="38%" r="62%">` +
    `<stop offset="0" stop-color="#ffe3b4" stop-opacity="0.46"/>` +
    `<stop offset="1" stop-color="#ffd8a0" stop-opacity="0"/></radialGradient></defs>` +
    `<rect width="${W}" height="${H}" fill="url(#g)"/></svg>`,
);
const topGlow = Buffer.from(
  `<svg width="${W}" height="${H}"><defs><radialGradient id="t" cx="50%" cy="18%" r="52%">` +
    `<stop offset="0" stop-color="#ffe9c6" stop-opacity="0.05"/>` +
    `<stop offset="1" stop-color="#ffe3b8" stop-opacity="0"/></radialGradient></defs>` +
    `<rect width="${W}" height="${H}" fill="url(#t)"/></svg>`,
);
const bottomLift = Buffer.from(
  `<svg width="${W}" height="${H}"><defs><linearGradient id="b" x1="0" y1="0" x2="0" y2="1">` +
    `<stop offset="0.5" stop-color="#ffd9ac" stop-opacity="0"/>` +
    `<stop offset="1" stop-color="#ffd9ac" stop-opacity="0.10"/></linearGradient></defs>` +
    `<rect width="${W}" height="${H}" fill="url(#b)"/></svg>`,
);
// Затемнення під текстом немає: власник заборонив темну смугу під текстом.
// Низ лишається теплим полем кадру (його тримає `bottomWarm`), а краї файлу
// зливаються з #a06239 тим самим переходом, що й раніше.
// Тепле світло під текстом: без нього нижня половина читається як пласка
// заливка, і кадр «обривається» під плашками.
const bottomWarm = Buffer.from(
  `<svg width="${W}" height="${H}"><defs>` +
    `<radialGradient id="bw" cx="50%" cy="78%" r="58%">` +
    `<stop offset="0" stop-color="#ffd9a2" stop-opacity="0.3"/>` +
    `<stop offset="0.62" stop-color="#ffc887" stop-opacity="0.14"/>` +
    `<stop offset="1" stop-color="#ffbe78" stop-opacity="0"/></radialGradient></defs>` +
    `<rect width="${W}" height="${H}" fill="url(#bw)"/></svg>`,
);
// Верх — рівна тепла смуга під смужками прогресу, як у кадрах 1 і 2:
// без неї згенероване світло вибиває білий і шапка втрачає контраст.
const topScrim = Buffer.from(
  `<svg width="${W}" height="${H}"><defs><linearGradient id="ts" x1="0" y1="0" x2="0" y2="1">` +
    `<stop offset="0" stop-color="#6d3c1d" stop-opacity="0.34"/>` +
    `<stop offset="0.16" stop-color="#6d3c1d" stop-opacity="0.16"/>` +
    `<stop offset="1" stop-color="#6d3c1d" stop-opacity="0"/></linearGradient></defs>` +
    `<rect width="${W}" height="380" fill="url(#ts)"/></svg>`,
);

// Повітряні деталі — бульбашки й іскри по всьому кадру, а не тільки внизу:
// верх мусить дихати так само, як низ. Малюю їх тут, а не в генерації, щоб
// положення було передбачуваним і не залазило під текст.
const visible = (x) => x > 40 && x < W - 40;
const bubbles = [
  [30, 206, 64],
  [722, 250, 56],
  [736, 520, 36],
  [16, 636, 42],
  [730, 852, 46],
  [24, 966, 28],
  [742, 1120, 30],
  [16, 1176, 46],
  [738, 1276, 38],
  [64, 1330, 22],
];
const sparkles = [
  [150, 152, 26],
  [604, 168, 16],
  [96, 330, 14],
  [662, 392, 20],
  [118, 560, 12],
  [692, 640, 16],
  [92, 800, 14],
  [676, 964, 22],
  [130, 1176, 14],
  [636, 1252, 18],
  [86, 1290, 12],
  [664, 1082, 14],
  [112, 1078, 12],
];
const star = (x, y, s) => {
  const k = s * 0.13;
  return `<polygon points="${x},${y - s} ${x + k},${y - k} ${x + s},${y} ${x + k},${y + k} ${x},${y + s} ${x - k},${y + k} ${x - s},${y} ${x - k},${y - k}" fill="#fffaf0"/>`;
};
const decor = Buffer.from(
  `<svg width="${W}" height="${H}"><defs>` +
    `<radialGradient id="bub" cx="34%" cy="26%" r="74%">` +
    `<stop offset="0" stop-color="#fffdf7" stop-opacity="0.96"/>` +
    `<stop offset="0.44" stop-color="#ffe9d2" stop-opacity="0.34"/>` +
    `<stop offset="0.78" stop-color="#cf9a6b" stop-opacity="0.16"/>` +
    `<stop offset="1" stop-color="#fff6e8" stop-opacity="0.62"/></radialGradient>` +
    `<filter id="soft" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="${8}"/></filter>` +
    `<filter id="halo" x="-80%" y="-80%" width="260%" height="260%"><feGaussianBlur stdDeviation="${7}"/></filter>` +
    `</defs>` +
    bubbles
      .map(
        ([x, y, r]) =>
          `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#bub)" stroke="#fff4e2" stroke-opacity="0.55" stroke-width="1.6"/>` +
          `<ellipse cx="${x - r * 0.34}" cy="${y - r * 0.4}" rx="${r * 0.28}" ry="${r * 0.17}" fill="#fffdf8" opacity="0.9" filter="url(#soft)"/>`,
      )
      .join("") +
    sparkles
      .filter(([x]) => visible(x))
      .map(
        ([x, y, s]) =>
          `<g filter="url(#halo)" opacity="0.85">${star(x, y, s * 1.5)}</g>${star(x, y, s)}`,
      )
      .join("") +
    `</svg>`,
);
// Блиск: широка засвітка поверх сцени — без неї кадр виглядає матовим.
const shine = Buffer.from(
  `<svg width="${W}" height="${H}"><defs>` +
    `<radialGradient id="sh" cx="50%" cy="34%" r="48%">` +
    `<stop offset="0" stop-color="#fff6e4" stop-opacity="0.26"/>` +
    `<stop offset="0.55" stop-color="#ffe2b6" stop-opacity="0.16"/>` +
    `<stop offset="1" stop-color="#ffe2b6" stop-opacity="0"/></radialGradient></defs>` +
    `<rect width="${W}" height="${H}" fill="url(#sh)"/></svg>`,
);
// Рівне затемнення **всього поля**: білий текст мусить читатися на світлій
// сцені. Це не смуга під текстом, а один тон на весь кадр — плашки ляжуть
// поверх уже затемненої сцени й лишаться світлими.
const shade = Buffer.from(
  `<svg width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="#3a1b0c" opacity="0.3"/></svg>`,
);
const bg = await sharp(path.join(here, "bg.jpg"))
  .resize(W, H)
  .modulate({ brightness: BRIGHTNESS, saturation: SATURATION })
  .composite([
    { input: glow, blend: "screen" },
    { input: shine, blend: "screen" },
    { input: topGlow, blend: "screen" },
    { input: bottomLift, blend: "screen" },
    { input: bottomWarm, blend: "screen" },
    { input: decor, blend: "over" },
    { input: topScrim, blend: "over" },
    { input: shade, blend: "over" },
  ])
  .png()
  .toBuffer();

// 3. плашки поверх сцени + підйом тіней і стик країв у колір поля
const { data, info } = await sharp(bg)
  .composite([{ input: plates, top: 0, left: 0 }])
  .ensureAlpha()
  .raw()
  .toBuffer({ resolveWithObject: true });
// Низ довший за верх: під кадром одразу йде смуга Telegram того самого
// кольору, і стик мусить бути непомітним — тому плавний перехід до #a06239
// починається за ~160 px до низу.
const C = info.channels,
  FT_TOP = 200,
  FT_BOTTOM = 300,
  FL = 72;
for (let y = 0; y < H; y++) {
  for (let x = 0; x < W; x++) {
    const i = (y * W + x) * C;
    const L = lum(data[i], data[i + 1], data[i + 2]);
    if (L < T) {
      const k = 1 - L / T;
      for (let c = 0; c < 3; c++)
        data[i + c] = Math.round(data[i + c] + (WARM[c] - data[i + c]) * k);
    }
    for (let c = 0; c < 3; c++) if (data[i + c] < FLOOR) data[i + c] = FLOOR;
    const dT = y / FT_TOP,
      dB = (H - 1 - y) / FT_BOTTOM,
      dx = Math.min(x, W - 1 - x) / FL;
    const a = Math.max(0, Math.min(1, Math.min(dT, dB, dx)));
    const e = a * a * a * (a * (a * 6 - 15) + 10); // smootherstep: стик зовсім м'який
    for (let c = 0; c < 3; c++) data[i + c] = Math.round(data[i + c] * e + B[c] * (1 - e));
  }
}
await sharp(data, { raw: { width: W, height: H, channels: C } })
  .jpeg({ quality: 95, chromaSubsampling: "4:4:4", mozjpeg: true })
  .toFile(OUT);

const chk = await sharp(OUT).removeAlpha().raw().toBuffer({ resolveWithObject: true });
let tot = 0,
  n = 0;
for (let i = 0; i < chk.data.length; i += chk.info.channels) {
  tot += lum(chk.data[i], chk.data[i + 1], chk.data[i + 2]);
  n++;
}
const hex = (v) => v.toString(16).padStart(2, "0");
const at = (y) => {
  const i = (y * W + 376) * chk.info.channels;
  return "#" + hex(chk.data[i]) + hex(chk.data[i + 1]) + hex(chk.data[i + 2]);
};
const band = (from, to) => {
  let s2 = 0,
    n2 = 0;
  for (let y = from; y < Math.min(to, H); y++)
    for (let x = 0; x < W; x += 3) {
      const i = (y * W + x) * chk.info.channels;
      s2 += lum(chk.data[i], chk.data[i + 1], chk.data[i + 2]);
      n2++;
    }
  return (s2 / n2).toFixed(0);
};
console.log(
  "written",
  OUT,
  "mean",
  (tot / n).toFixed(1),
  "edges",
  at(0),
  at(H - 1),
  "bands",
  [band(0, 40), band(400, 460), band(700, 760), band(1000, 1060), band(1300, 1392)].join("/"),
);
