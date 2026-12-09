/**
 * Admin sidebar navigation — конфігурований Zustand store.
 *
 * Замінює захардкоджений navItems.ts: пункти меню зберігаються
 * в стані store і можуть бути оновлені в runtime (наприклад,
 * з API або налаштувань адміна). Дефолтні значення відповідають
 * попередньому хардкоду.
 *
 * @module web-admin-dev/src/layout/Sidebar/adminNav.store
 */

import { create } from "zustand";
import type { IconName } from "@wwwuabot/shared";
import deskLabels from "../../pages/desk/desk-labels.json";
import featuresLabels from "../../pages/features/features-labels.json";
import projectsLabels from "../../pages/projects/projects-labels.json";
import docsLabels from "../../pages/docs/docs-labels.json";

// ── Types ────────────────────────────────────────────────────────

export interface AdminNavItem {
  /** Маршрут (react-router path). */
  to: string;
  /** Людська назва пункту. */
  label: string;
  /** Ключ SVG-іконки з реєстру @wwwuabot/shared. */
  icon: IconName;
}

export interface AdminNavSection {
  /** Заголовок секції. null = пункти без групи (верхній блок). */
  title: string | null;
  items: AdminNavItem[];
}

interface AdminNavState {
  /** Поточна конфігурація секцій навігації. */
  sections: AdminNavSection[];
  /** Оновити весь список секцій. */
  setSections: (sections: AdminNavSection[]) => void;
  /** Додати пункт до існуючої секції (за індексом або назвою). */
  addItem: (sectionIndex: number, item: AdminNavItem) => void;
  /** Видалити пункт за route path. */
  removeItem: (to: string) => void;
}

// ── Default config (from legacy navItems.ts) ─────────────────────

/* Один список без заголовків: назви груп («Сценарії», «Адміністрування»)
   повторювали пункти під ними й додавали рядки, які нічого не ведуть. */
const DEFAULT_SECTIONS: AdminNavSection[] = [
  {
    title: null,
    items: [
      { to: "/", label: "Головна", icon: "home" },
      // Контент розділено за поверхнею: «Платформа» — сторінки й екрани
      // (`page_data`), «Бот» — повідомлення, фото й кнопки. Сховище одне, тож
      // це два входи в ті самі рядки, а не дві таблиці.
      { to: "/users", label: "Користувачі", icon: "users" },
      // Звернення зі сторінки відмови: люди пишуть їх, не маючи доступу, тож
      // адміністратор дивиться на них поруч із тими, хто доступу має.
      { to: "/messages", label: "Повідомлення", icon: "mail" },
      // Аналітика — поруч із людьми: питання «що вона робила» починають із
      // журналу дій, а не зі зрізів коду.
      { to: "/analytics", label: "Аналітика", icon: "pulse" },
      // Стіл — наш спільний простір; підпис лежить у даних макета, щоб гейт
      // текстів не рахував ще одне слово в коді (див. docs/SCREEN_TEXTS.md).
      { to: "/desk", label: deskLabels.title, icon: "mail" },
      // Моніторинг — до налаштувань: зріз показує, у якому стані проєкт
      // (код, репозиторій), і це найчастіший привід відкрити панель без
      // конкретної задачі.
      { to: "/monitoring", label: "Моніторинг", icon: "bar-chart" },
      // Документація — там само: «як це влаштовано» читають тоді ж, коли
      // дивляться стан проєкту. База — джерело, панель лише читає її.
      { to: "/docs", label: docsLabels.nav, icon: "book" },
      // Є-data — поруч із моніторингом: це та сама «повна картина», лише про
      // гроші громади, а не про код і репозиторій.
      { to: "/spending", label: "Є-data", icon: "wallet" },
      { to: "/platform", label: "Платформа", icon: "globe" },
      // Фічі — поруч із контентом: питання «що бачить цей проєкт» виникає
      // тоді ж, коли наповнюєш його екрани.
      { to: "/features", label: featuresLabels.nav, icon: "grid" },
      // Проєкти — там само, бо режим входу відповідає на те саме питання «що
      // бачить цей проєкт», лише з боку людини, яка ще не в ньому.
      { to: "/projects", label: projectsLabels.nav, icon: "folder" },
      { to: "/bot", label: "Бот", icon: "bot" },
      { to: "/bot-settings", label: "Налаштування бота", icon: "settings" },
      { to: "/profile", label: "Профіль", icon: "user" },
    ],
  },
];

// ── Store ────────────────────────────────────────────────────────

export const useAdminNav = create<AdminNavState>((set) => ({
  sections: DEFAULT_SECTIONS,

  setSections: (sections) => set({ sections }),

  addItem: (sectionIndex, item) =>
    set((state) => {
      const sections = [...state.sections];
      const section = { ...sections[sectionIndex] };
      section.items = [...section.items, item];
      sections[sectionIndex] = section;
      return { sections };
    }),

  removeItem: (to) =>
    set((state) => ({
      sections: state.sections.map((section) => ({
        ...section,
        items: section.items.filter((item) => item.to !== to),
      })),
    })),
}));
