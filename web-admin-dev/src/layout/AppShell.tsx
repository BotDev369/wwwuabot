import { useState } from "react";
import { Outlet } from "react-router-dom";
import { Icon } from "@wwwuabot/shared";
import { MenuMark } from "@wwwuabot/ui/nav";
import { Sidebar } from "./Sidebar/Sidebar";
import { useIsMobile } from "./useIsMobile";
import { useMobileNav } from "./useMobileNav";
import { logout } from "../shared/api/auth.api";

export type PageChrome = { title?: string };

export function AppShell() {
  const isMobile = useIsMobile();
  const { open, toggle, close } = useMobileNav();
  const [pageTitle, setPageTitle] = useState<string | null>(null);

  async function handleLogout() {
    await logout();
    window.location.reload();
  }

  return (
    <div className="wb-app">
      {isMobile && open && <div className="app-drawer-overlay" onClick={close} />}
      {/* `onClose` — та сама дія, що в скрима: меню-поверхня (телефон) закриває
          себе сама, бо гамбургер у шапці лишається під нею. */}
      <Sidebar open={isMobile && open} onNavigate={close} onClose={close} />
      <div className="wb-app-main">
        <header className="wb-app-header">
          <span className="wb-app-title">{pageTitle ?? "WWWUABOT Admin"}</span>
          {/* Стандарт хедера: меню — **завжди справа**, останнім у рядку.
              Той самий клас і та сама розмітка, що в гамбургері PageRenderer:
              на мобільному обидві оболонки мають однакову кнопку меню. */}
          <div className="wb-app-header-actions">
            <button type="button" className="wb-app-logout" onClick={handleLogout}>
              <Icon name="logout" size={16} />
              <span>Вийти</span>
            </button>
            <button
              type="button"
              className="wb-menubtn hamburger wb-app-hamburger"
              onClick={toggle}
              aria-label={open ? "Закрити меню" : "Відкрити меню"}
              aria-expanded={open}
              data-open={open ? "true" : undefined}
            >
              <MenuMark open={open} />
            </button>
          </div>
        </header>
        {/* Єдина навігація панелі — сайдбар: друга смуга внизу лише займала
            місце на екрані й повторювала ті самі розділи. */}
        <main className="wb-app-body">
          <Outlet context={{ setPageTitle }} />
        </main>
      </div>
    </div>
  );
}
