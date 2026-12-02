/**
 * Router — маршрути будуються з реєстру екранів.
 *
 * `SCREEN_ROUTES` — це `key → компонент` (код), злитий із адресою з
 * `registry.json` (дані). Тому новий екран не потребує правки цього файлу:
 * рядок у реєстрі + компонент у карті, і маршрут з'явився.
 *
 * **Виняток — рівно три маршрути.** `/` — вітрина входу: рядок реєстру вона
 * має (`entry`), але як вкладений маршрут не існує — це index; `c/:key` —
 * головна спільноти за її ключем; `*` — catch-all сторінки контенту за її
 * `slug`. Усі три стоять тут, бо реєстр описує **екрани платформи**, а ключ
 * спільноти й адреси сторінок людей — довільні.
 *
 * @module web-platform-dev/src/app/router
 */

import { createBrowserRouter } from "react-router-dom";
import { PlatformShell } from "@/layout/PlatformShell";
import { CommunityRoute } from "@/pages/communities/CommunityRoute";
import { ScenarioPage } from "@/pages/ScenarioPage";
import { ENTRY_ELEMENT, SCREEN_ROUTES } from "./screen-routes";

export const router = createBrowserRouter([
  {
    element: <PlatformShell />,
    children: [
      { index: true, element: ENTRY_ELEMENT },
      // Головна спільноти: сюди веде картка каталогу й посилання на спільноту.
      { path: "c/:key", element: <CommunityRoute /> },
      ...SCREEN_ROUTES.map((route) => ({ path: route.path, element: route.element })),
      // Catch-all: сторінка за її адресою (`/galyashop`, `/viruvannia/...`).
      { path: "*", element: <ScenarioPage /> },
    ],
  },
]);
