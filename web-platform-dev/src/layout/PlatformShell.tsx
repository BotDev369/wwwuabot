/**
 * Каркас платформи: верхівка екрана, хедер, сайдбар і сторінка.
 * Один підхід на всі екрани: рідна шапка Telegram, графічна верхівка її ж
 * кольором, крохи зліва й гамбургер справа, без повного екрана; системна
 * «назад» веде в історію. Правила — `docs/PLATFORM_CHROME.md`.
 *
 * @module web-platform-dev/src/layout/PlatformShell
 */

import { useCallback, useContext, useEffect, useRef, useState, type ReactElement } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { matchScreen } from "@wwwuabot/shared/screens";
import { TenantGate } from "@/app/TenantGate";
import { AppBar, ScreenChromeContext, ScreenChromeProvider } from "@wwwuabot/ui/nav";
import { JournalBridge } from "./JournalBridge";
import { MENU_BREAD } from "./menu-bread";
import { MenuOpenContext } from "./menu-open";
import { PlatformSidebar } from "./PlatformSidebar";
import { REGISTRY_ROWS } from "./registry-rows";
import { ScreenHead } from "./ScreenHead";
import { TenantSwitcher } from "./TenantSwitcher";
import { ScreensProvider } from "./ScreensProvider";
import { shellChromeFor } from "./shell-chrome";
import { screenLead } from "./screen-lead";
import { accentHue, screenAccent, sectionTone } from "./screen-tone";
import { useScreens } from "./useScreens";
import { useUnreadBadge } from "./useUnreadBadge";

/** Скільки рівнів верхівки знає продукт: 1 — розділ, 2 — підрозділ, 3 — сторінка. */
const MAX_DEPTH = 3;

/**
 * Внутрішній каркас: стоїть **усередині** провайдерів, бо крохи потребують і
 * назву з екрана, і реєстр із бази.
 */
function PlatformFrame(): ReactElement {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const chrome = useContext(ScreenChromeContext)?.chrome;
  const { rows, ready } = useScreens();
  // Один лічильник на весь хром: те саме число бачать кнопка меню й пункт
  // «Повідомлення», а сервер опитується один раз, а не двічі.
  const unread = useUnreadBadge();
  const [navOpen, setNavOpen] = useState(false);
  // Хто відкрив меню: після закриття фокус повертається туди ж, а не на початок
  // сторінки — інакше клавіатура й скрінрідер втрачали місце.
  const navOpener = useRef<HTMLElement | null>(null);
  const closeNav = useCallback(() => {
    setNavOpen(false);
    const opener = navOpener.current;
    navOpener.current = null;
    if (opener) queueMicrotask(() => opener.focus({ preventScroll: true }));
  }, []);
  const toggleNav = useCallback(() => {
    if (navOpen) {
      closeNav();
      return;
    }
    const active = document.activeElement;
    navOpener.current = active instanceof HTMLElement ? active : null;
    setNavOpen(true);
  }, [closeNav, navOpen]);

  useEffect(() => {
    if (!navOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeNav();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [closeNav, navOpen]);

  // Перший кадр холодного старту: доки `/api/screens` не відповів, меню й крохи
  // будуються з реєстру. Інакше deep link у спільноту відкривався б порожнім
  // каркасом без жодного пункту — і «Спільнот» у ньому теж не було б.
  const menuRows = ready ? rows : REGISTRY_ROWS;
  // Назву й крохи дає реєстр; екран лише уточнює назву з даних (трекер, товар).
  const shellChrome = shellChromeFor(chrome, menuRows, pathname);
  // Ведучий рядок верхівки — з тієї самої адреси, що й назва: підпис не може
  // відстати від екрана, бо береться з реєстру, а не з розмітки сторінки.
  // Адреси поза реєстром (товар, замовлення, крок проходження) успадковують
  // підпис свого розділу — верхівка без тексту не лишається ніде.
  const lead = screenLead(matchScreen(pathname)?.screen.key ?? pathname.split("/")[1] ?? null);
  // Головна — обкладинка від самого верху: нашого хедера на ній немає зовсім,
  // а рідний хедер Telegram фарбується кольором верхньої смуги графіки.
  const isHome = pathname === "/";
  // Вітрина спільнот і сторінка спільноти — свій верх, як у Skool: над ними
  // немає ні наших хлібних крихт, ні перемикача спільнот, ні тла розділу.
  // Вітрина малює власну білу смугу з гамбургером і назвою, сторінка спільноти —
  // власну смугу з «назад» і назвою.
  const isBareWhite = pathname === "/communities" || pathname.startsWith("/c/");
  const isBare = isHome || isBareWhite;
  // Глибина — це й «сутність» сторінки: розділ, підрозділ чи сторінка в ньому.
  const depth = Math.min(
    MAX_DEPTH,
    Math.max(1, shellChrome.ancestors.length + (shellChrome.title ? 1 : 0)),
  );

  // Атрибути на `<html>` — єдиний шлях до нативного хрому: `data-chrome`
  // фарбує шапку клієнта кольором обкладинки, `data-tone` — тоном розділу.
  // Обидва читають CSS (`.wb-appbar`, верхівка) і `telegram-chrome`.
  useEffect(() => {
    const root = document.documentElement;
    if (isHome) {
      root.setAttribute("data-chrome", "hero");
      root.removeAttribute("data-tone");
      root.style.removeProperty("--chrome-section-bg");
    } else if (isBareWhite) {
      // Шапка клієнта на вітрині спільнот і на сторінці спільноти біла, як і
      // сама сторінка: кремовий тон розділу тут читався б як інший продукт.
      root.removeAttribute("data-chrome");
      root.removeAttribute("data-tone");
      root.style.setProperty("--chrome-section-bg", "#ffffff");
      root.style.setProperty("--head-hue", "0deg");
    } else {
      root.removeAttribute("data-chrome");
      root.setAttribute("data-tone", String(sectionTone(pathname)));
      // Акцент екрана = колір шапки клієнта: від нього йде вся верхівка.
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
  }, [isBareWhite, isHome, pathname]);

  // Повноекранного режиму більше немає ніде: рідна шапка клієнта лишається на
  // кожному екрані — як на головній. `exitFullscreen` — лише прибиральник:
  // клієнт, що зайшов у повний екран раніше (стара сесія), мусить із нього
  // вийти, інакше шапки не буде видно взагалі.
  useEffect(() => {
    const webApp = window.Telegram?.WebApp;
    try {
      webApp?.exitFullscreen?.();
    } catch {
      /* клієнт не знає методу — лишається як є */
    }
  }, []);

  // «Назад» веде назад, а не закриває застосунок. Поки `BackButton` прихована,
  // Telegram закриває Mini App системною кнопкою; показана — віддає натиск нам.
  // На головній історії немає: там кнопку ховаємо, і клієнт малює «✕».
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
      {/* Журнал бачить «відкрив сторінку», «відкрив модалку» й дії в них — а не
          запити, які екран зробив сам. */}
      <JournalBridge />
      {/* Меню — на весь екран, тож затемнення під ним немає: дотик поза ним
          неможливий, а закривають хрестик у самому меню, Escape чи перехід. */}
      <PlatformSidebar
        open={navOpen}
        onClose={closeNav}
        screens={menuRows}
        pathname={pathname}
        unread={unread}
      />
      {/* Сторінка під меню неактивна: Tab і клік лишаються в меню, а не в
          крошках, які воно накриває. */}
      <MenuOpenContext.Provider value={toggleNav}>
        <div className="wb-platform-main" inert={navOpen}>
          <div className="wb-screen" data-depth={depth} data-tone={sectionTone(pathname)}>
            {!isBare && (
              <AppBar
                chrome={shellChrome}
                onMenu={toggleNav}
                menuOpen={navOpen}
                menuPhoto={MENU_BREAD}
                menuBadge={unread}
                onNavigate={(href) => {
                  navigate(href);
                  closeNav();
                }}
              />
            )}
            {/* Перемикач спільнот — між хедером і підписом: це частина шапки,
              а не пункт меню, і на обкладинці його немає (там інший шар). */}
            {!isBare && <TenantSwitcher />}
            {/* Назва й підпис — на тому самому кольорі, що й хедер: три смуги
              (шапка Telegram, наш хедер, початок тла) — одна поверхня. */}
            {!isBare && <ScreenHead title={shellChrome.title} lead={lead} />}
            <Outlet />
          </div>
        </div>
      </MenuOpenContext.Provider>
    </div>
  );
}

/**
 * Оболонка платформи — **без винятків для вітрини**: `/` теж екран реєстру
 * (`entry`), тож він живе в тому самому каркасі. Другої шапки немає: свою
 * брендову строку вітрина не малює.
 */
export function PlatformShell(): ReactElement {
  return (
    <ScreensProvider>
      <ScreenChromeProvider>
        {/* Гейт стоїть усередині провайдера реєстру: відмова за членством
            видна лише з відповіді `/api/screens` (`app/TenantGate.tsx`). */}
        <TenantGate>
          <PlatformFrame />
        </TenantGate>
      </ScreenChromeProvider>
    </ScreensProvider>
  );
}
