// Знімки всіх кадрів головної-сторіз у справжньому застосунку.
// Запуск: LD_LIBRARY_PATH=… FONTCONFIG_PATH=… node docs/proof/shoot-stories.mjs
import { chromium } from "playwright";

const browser = await chromium.launch({
  executablePath: `${process.env.HOME}/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome`,
});
const page = await browser.newPage({
  viewport: { width: 390, height: 844 },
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

const frames = ["brand", "communities", "create", "menu"];
for (let index = 0; index < frames.length; index++) {
  await page.evaluate((i) => {
    const track = document.querySelector(".wb-stories-track");
    track.scrollTo({ left: track.clientWidth * i, behavior: "auto" });
  }, index);
  await page.waitForTimeout(500);
  const target =
    index === 0
      ? page.locator(".wb-story.wb-showcase-hero")
      : page.locator(`.wb-story[data-story="${frames[index]}"]`);
  await target.screenshot({ path: `docs/proof/story-${index + 1}-${frames[index]}.png` });
}
// Числа для перевірки: де закінчується кадр 1 і де починається назва.
const hero = await page.evaluate(() => {
  const card = document.querySelector(".wb-story.wb-showcase-hero");
  const art = document.querySelector(".wb-showcase-frame");
  const title = document.querySelector(".wb-showcase-title");
  const top = card.getBoundingClientRect().top;
  return {
    artTop: Math.round(art.getBoundingClientRect().top - top),
    artBottom: Math.round(art.getBoundingClientRect().bottom - top),
    artWidth: Math.round(art.getBoundingClientRect().width),
    titleTop: Math.round(title.getBoundingClientRect().top - top),
  };
});
console.log("hero", JSON.stringify(hero));
await browser.close();
