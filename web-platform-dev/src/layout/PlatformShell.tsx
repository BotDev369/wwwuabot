/**
 * Каркас платформи: хедер і сторінка. Меню платформи більше немає — головна
 * показує спільноти, а всередині спільноти людина ходить своїми екранами й
 * системною «назад». Правила — `docs/PLATFORM_CHROME.md`.
 *
 * @module web-platform-dev/src/layout/PlatformShell
 */

import { useContext, useEffect, type ReactElement } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { matchScreen } from "@wwwuabot/shared/screens";
import { TenantGate } from "@/app/TenantGate";
import { AppBar, ScreenChromeContext, ScreenChromeProvider } from "@wwwuabot/ui/nav";
import { JournalBridge } from "./JournalBridge";
import { REGISTRY_ROWS } from "./registry-rows";
import { ScreenHead } from "./ScreenHead";
import { ScreensProvider } from "./ScreensProvider";
import { shellChromeFor } from "./shell-chrome";
import { screenLead } from "./screen-lead";
import { accentHue, screenAccent, sectionTone } from "./screen-tone";
import { useScreens } from "./useScreens";

/** Скільки рівнів верхівки знає продукт: 1 — розділ, 2 — підрозділ, 3 — сторінка. */
const MAX_DEPTH = 3;

/** Внутрішній каркас: усередині провайдерів, бо крохи беруть назву з реєстру. */
function PlatformFrame(): ReactElement {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const chrome = useContext(ScreenChromeContext)?.chrome;
  const { rows, ready } = useScreens();

  // Перший кадр холодного старту: доки `/api/screens` не відповів, крохи
  // будуються з реєстру — екран не лишається без назви.
  const menuRows = ready ? rows : REGISTRY_ROWS;
  const shellChrome = shellChromeFor(chrome, menuRows, pathname);
  const lead = screenLead(matchScreen(pathname)?.screen.key ?? pathname.split("/")[1] ?? null);
  // Головна — вітрина спільнот: свій хедер, без нашої смуги й без назви зверху.
  const isHome = pathname === "/";
  const depth = Math.min(
    MAX_DEPTH,
    Math.max(1, shellChrome.ancestors.length + (shellChrome.title ? 1 : 0)),
  );

  // Атрибути на `<html>` — єдиний шлях до нативного хрому: `data-chrome`
  // фарбує шапку клієнта кольором обкладинки, `data-tone` — тоном розділу.
  useEffect(() => {
    const root = document.documentElement;
    if (isHome) {
      root.setAttribute("data-chrome", "hero");
      root.removeAttribute("data-tone");
      root.style.removeProperty("--chrome-section-bg");
    } else {
      root.removeAttribute("data-chrome");
      root.setAttribute("data-tone", String(sectionTone(pathname)));
      const accent = screenAccent(pathname);
      root.style.setProperty("--chrome-section-bg", accent);
      root.style.setProperty("--head-hue", `${accentHue(accent)}deg`);
    }
    return () => {
      root.removeAttribute("data-chrome");
      root.removeAttribute("data-tone");
      root.style.removeProperty("--chrome-section-bg");
      root.style.removeProperty("--head-hue");
    };
  }, [isHome, pathname]);

  // Повноекранного режиму немає ніде: рідна шапка клієнта лишається на кожному
  // екрані. `exitFullscreen` — прибиральник для старої сесії.
  useEffect(() => {
    const webApp = window.Telegram?.WebApp;
    try {
      webApp?.exitFullscreen?.();
    } catch {
      /* клієнт не знає методу — лишається як є */
    }
  }, []);

  // «Назад» веде назад, а не закриває застосунок. На головній історії немає.
  useEffect(() => {
    const back = window.Telegram?.WebApp?.BackButton;
    if (!back?.show) return;
    if (isHome) {
      back.hide?.();
      return;
    }
    const onBack = () => {
      const index = (window.history.state as { idx?: number } | null)?.idx ?? 0;
      if (index > 0) navigate(-1);
      else navigate("/", { replace: true });
    };
    back.onClick?.(onBack);
    back.show();
    return () => back.offClick?.(onBack);
  }, [isHome, navigate]);

  return (
    <div className="wb-platform">
      {/* Журнал бачить «відкрив сторінку» й дії в модалках — а не запити екрана. */}
      <JournalBridge />
      <div className="wb-platform-main">
        <div className="wb-screen" data-depth={depth} data-tone={sectionTone(pathname)}>
          {!isHome && <AppBar chrome={shellChrome} onNavigate={(href) => void navigate(href)} />}
          {!isHome && <ScreenHead title={shellChrome.title} lead={lead} />}
          <Outlet />
        </div>
      </div>
    </div>
  );
}

/** Оболонка платформи: одна на всі екрани, без меню й без другої шапки. */
export function PlatformShell(): ReactElement {
  return (
    <ScreensProvider>
      <ScreenChromeProvider>
        {/* Гейт усередині провайдера: відмова за членством видна лише з `/api/screens`. */}
        <TenantGate>
          <PlatformFrame />
        </TenantGate>
      </ScreenChromeProvider>
    </ScreensProvider>
  );
}
