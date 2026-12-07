/**
 * Сайдбар платформи — та сама коробка `SideBar`, що в адмінці: тут лишається
 * рівно склад пунктів — **список головної** (`PlatformNavList`).
 * Верхній рядок один на всю платформу: «Меню» ліворуч, праворуч — тема й
 * закриття, як в адмінці. Фото, імені й пошуку немає: це список розділів.
 *
 * @module web-platform-dev/src/layout/PlatformSidebar
 */
import { useEffect, useRef, type ReactElement } from "react";
import { useNavigate } from "react-router-dom";
import { MENU_LABEL, SideBar } from "@wwwuabot/ui/nav";
import { Icon, ThemePicker } from "@wwwuabot/shared";
import type { ScreenRow } from "@wwwuabot/shared/screens";
import { PlatformNavList } from "./PlatformNavList";
import { platformNav, type PlatformNavGroup } from "./screen-nav";

interface PlatformSidebarProps {
  /** Екрани з реєстру: підпис, іконка й адреса пункту живуть у базі. */
  screens: readonly ScreenRow[];
  /** Поточна адреса — для підсвіченого пункту. */
  pathname: string;
  /** Виїзне меню відкрите (телефон). */
  open?: boolean;
  /** Закрити меню: хрестик у верхньому рядку або перехід за пунктом. */
  onClose?: () => void;
  /** Скільки повідомлень непрочитано — число на пункті «Повідомлення». */
  unread?: number;
}

export function PlatformSidebar({
  screens,
  pathname,
  open = false,
  onClose,
  unread = 0,
}: PlatformSidebarProps): ReactElement {
  const navigate = useNavigate();
  const closeRef = useRef<HTMLButtonElement>(null);
  // «Головна» — перший пункт меню й окремою групою: це повернення на обкладинку,
  // а не ще один розділ серед розділів. Пункт — дані, тож і додається до груп.
  const groups: PlatformNavGroup[] = [
    {
      key: "home",
      title: null,
      items: [
        {
          key: "home",
          label: "Головна",
          icon: "home",
          href: "/",
          active: pathname === "/",
        },
      ],
    },
    ...platformNav(screens, pathname),
  ];

  // Непрочитане несе лише «Повідомлення»: число ставить сервер, а тут воно
  // лягає на той пункт, до якого належить. Інші пункти лишаються без позначки.
  const shown =
    unread > 0
      ? groups.map((group) => ({
          ...group,
          items: group.items.map((item) =>
            item.key === "messages" ? { ...item, badge: unread } : item,
          ),
        }))
      : groups;

  // Меню — поверхня на весь екран: фокус входить у неї разом із нею, інакше
  // Tab вів би сторінку під меню. Закриття повертає фокус туди, звідки прийшли
  // (це робить каркас).
  useEffect(() => {
    if (open) closeRef.current?.focus({ preventScroll: true });
  }, [open]);

  return (
    <>
      {/* Skool закриває меню дотиком поза шухлядою: затемнення — кнопка, а не
          декорація, тож дотик по ньому і є «закрити». */}
      {open && (
        <button
          type="button"
          className="wb-menu-backdrop"
          aria-label="Поза меню"
          onClick={() => onClose?.()}
        />
      )}
      <SideBar
        className={`wb-platform-sidebar${open ? " wb-platform-sidebar--open" : ""}`}
        // Верхній рядок меню стоїть рівно на місці хедера, який меню накриває:
        // слово «Меню» ліворуч, дві круглі дії праворуч — тема й єдине
        // закриття. Той самий рядок, що в адмінці: `[тема][✕]`.
        header={
          <div className="wb-platform-menutop">
            <p className="wb-platform-menutop__word">{MENU_LABEL}</p>
            <div className="wb-platform-menutop__actions">
              <button
                type="button"
                className="wb-platform-close"
                aria-label="Закрити меню"
                ref={closeRef}
                onClick={() => onClose?.()}
              >
                <Icon name="close" size={24} />
              </button>
            </div>
          </div>
        }
      >
        {/* Тема — рядком у самій шухляді, а не випадайкою з верхнього рядка:
            список над пунктами накривав їх і зсувався, коли відкривався. */}
        <div className="wb-platform-themes">
          <ThemePicker />
        </div>
        <PlatformNavList
          groups={shown}
          label="Навігація платформи"
          className="wb-platform-nav"
          // Перехід у межах SPA: повне перезавантаження в TWA втрачає стан.
          // Дотик по пункту закриває меню — інакше воно лишалось би поверх нової
          // сторінки.
          onNavigate={(href) => {
            navigate(href);
            onClose?.();
          }}
        />
      </SideBar>
    </>
  );
}
