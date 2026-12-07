/**
 * Стандарт хедера й теми — на рівні розмітки, яку рендерить код.
 *
 * Власник двічі бачив те, чого не має бути: вибір теми трьома рядками в меню й
 * кнопку меню не там, де він її чекає. Поведінку перевіряють DOM-тести, а цей —
 * стереже саму розмітку, бо саме вона розходилась: тема поверталась у хром
 * списком, а гамбургер — на лівий край.
 *
 * @module web-admin-dev/src/layout/header-standard.test
 */

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (path: string): string => readFileSync(new URL(path, import.meta.url), "utf8");

describe("стандарт хедера й теми", () => {
  it("меню адмінки — останнім у хедері, у блоці дій справа", () => {
    const source = read("./AppShell.tsx");
    const actions = source.indexOf("wb-app-header-actions");
    const logout = source.indexOf("wb-app-logout");
    const hamburger = source.indexOf("wb-app-hamburger");

    expect(source.indexOf("wb-app-title")).toBeGreaterThan(-1);
    // Дії йдуть після назви, а гамбургер — після виходу: він завжди крайній.
    expect(actions).toBeGreaterThan(source.indexOf("wb-app-title"));
    expect(logout).toBeGreaterThan(actions);
    expect(hamburger).toBeGreaterThan(logout);
  });

  it("тема в сайдбарі — у рядку хрестика, а не трьома рядками над пунктами", () => {
    const source = read("./Sidebar/Sidebar.tsx");

    expect(source).toContain("closeExtra={isMobile ? themeButton : undefined}");
    expect(source).toContain("<ThemeButton compact />");
    // Трьох рядків більше немає: старого слота під список тем у сайдбарі нема.
    expect(source).not.toContain("wb-nav-extra");
  });

  it("на вітрині спільнот меню — теж справа, після знака продукту", () => {
    const source = read("../../../web-platform-dev/src/pages/communities/CommunitiesPage.tsx");
    const mark = source.indexOf("wb-disc-top-mark");
    const menu = source.indexOf("wb-disc-top-menu");

    // Раніше ця смуга була єдиним екраном із меню зліва — саме її бачив власник.
    expect(mark).toBeGreaterThan(-1);
    expect(menu).toBeGreaterThan(mark);
  });

  it("у стилях не лишилось жодного правила під трирядковий вибір теми", () => {
    // `wb-nav-extra` — слот під список тем над пунктами меню; `wb-theme-option`
    // і `wb-theme-chooser` — самі рядки. Мертве правило описувало б стандарт,
    // якого вже немає, тож його не має бути ні в CSS, ні в каталозі.
    const files = [
      "../../../packages/shared/src/styles/app-chrome.css",
      "../../../packages/shared/src/styles/blocks.css",
      "../../../packages/shared/src/styles/platform.css",
      "../../../packages/shared/src/styles/showcase.css",
    ];
    for (const file of files) {
      const css = read(file);
      expect(css, file).not.toContain("wb-nav-extra");
      expect(css, file).not.toContain("wb-theme-option");
      expect(css, file).not.toContain("wb-theme-chooser");
    }
  });

  it("вибір теми — знак із меню в хромі, а рядок із трьох варіантів — у поверхні", () => {
    const source = read("../../../packages/shared/src/components/StyleToggle.tsx");

    // Хром (адмінка, сторіз, обкладинка) — один знак із меню з трьох назв.
    expect(source).toContain("wb-theme-menu");
    expect(source).toContain("menuitemradio");
    // Шухляда платформи — `ThemePicker`: три рівні варіанти рядком, без випадайки.
    // Це не список у хромі: `radiogroup` живе в окремому компоненті поверхні.
    expect(source).toContain("export function ThemePicker");
    expect(source).toContain('role="radiogroup"');
  });
});
