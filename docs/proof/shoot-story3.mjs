// Знімок третього кадру сторіз у справжньому застосунку: перевірка, що
// заголовок, підпис і кнопка не залазять на плашки кадру.
// Запуск: LD_LIBRARY_PATH=… FONTCONFIG_PATH=… node docs/proof/shoot-story3.mjs [висота]
import { chromium } from "playwright";

const height = Number(process.argv[2] || 754);
const browser = await chromium.launch({
  executablePath: `${process.env.HOME}/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome`,
});
const page = await browser.newPage({
  viewport: { width: 390, height },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
});
await page.route("**/*", (route) => {
  const path = new URL(route.request().url()).pathname;
  if (!path.startsWith("/api/")) return route.continue();
  route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify(
      path.startsWith("/api/communities") ? { communities: [] } : { allowed: true },
    ),
  });
});
await page.goto("http://127.0.0.1:3004/", { waitUntil: "networkidle" });
await page.waitForSelector(".wb-story");
const card = page.locator('.wb-story[data-story="create"]');
await page.evaluate(() => {
  const track = document.querySelector(".wb-stories-track");
  track.scrollTo({ left: track.clientWidth * 2, behavior: "auto" });
});
await page.waitForTimeout(600);
await card.screenshot({ path: `docs/proof/story3-fit-${height}.png` });
// Числа для перевірки: де кінець третьої плашки у файлі й де початок заголовка.
const box = await page
  .locator(".wb-story-title")
  .first()
  .evaluate((el) => {
    const cardEl = el.closest(".wb-story");
    return { top: el.getBoundingClientRect().top - cardEl.getBoundingClientRect().top };
  });
console.log("card", height, "titleTop", Math.round(box.top));
await browser.close();
