import { createBrowserRouter } from "react-router-dom";
import { AppShell } from "../layout/AppShell";
import { HomePage } from "../pages/home/HomePage";
import { PlatformPagesPage } from "../pages/platform/PlatformPagesPage";
import { FeaturesPage } from "../pages/features/FeaturesPage";
import { ProjectsPage } from "../pages/projects/ProjectsPage";
import { BotScenariosPage } from "../pages/bot/BotScenariosPage";
import { UsersPage } from "../pages/users/UsersPage";
import { AccessRequestsPage } from "../pages/messages/AccessRequestsPage";
import { BotSettingsPage } from "../pages/bot-settings/BotSettingsPage";
import { ProfilePage } from "../pages/profile/ProfilePage";
import { MonitoringPage } from "../pages/monitoring/MonitoringPage";
import { SpendingHubPage } from "../pages/spending/SpendingHubPage";
import { SpendingOrgsPage } from "../pages/spending/SpendingOrgsPage";
import { SpendingPaymentsPage } from "../pages/spending/SpendingPaymentsPage";
import { SpendingCodesPage } from "../pages/spending/SpendingCodesPage";
import { SpendingRecipientsPage } from "../pages/spending/SpendingRecipientsPage";
import { SpendingSyncPage } from "../pages/spending/SpendingSyncPage";
import { AnalyticsPage } from "../pages/analytics/AnalyticsPage";
import { DeskPage } from "../pages/desk/DeskPage";

/**
 * Маршрути web-admin.
 *
 * /users              — Користувачі
 * /messages           — Повідомлення: звернення зі сторінки відмови, повний
 *                       CRUD з панелі (`/api/admin/access-requests`)
 * /analytics          — Аналітика поведінки: журнал дій людей (бот і платформа),
 *                       по користувачах або за діапазоном часу
 * /desk               — Стіл: спільний простір Сергія й Buffy на базі й R2
 * /monitoring         — Моніторинг проєкту: зрізи код/GitHub, динаміка, історія
 * /spending           — Є-data: хаб можливостей — картки ведуть на власні
 *                       сторінки, а не збирають усе в одну таблицю
 * /spending/orgs      — розпорядники й договори обраного розпорядника
 * /spending/payments   — наскрізний список сплат громади за період
 * /spending/codes     — КЕКВ, КПК і бюджетна програма
 * /spending/recipients — отримувачі: топ за сумою у вибраному вікні
 * /spending/sync      — стан збору: кроки, помилки, довідка джерела
 * /projects           — Проєкти: список і режим входу кожного (за проханням чи
 *                       відкритий) — властивість проєкту, а не платформи (D41)
 * /style              — Єдиний UI: перелік кирпичиків платформи зі справжніми
 *                       зразками, класами й присудом ужитку в оболонках
 * /bot-settings       — Налаштування бота
 * /profile            — Профіль (акаунт панелі + профіль людини) — той самий
 *                       екран, що й у платформі, зі спільного `UserProfileCard`;
 *                       не рядок контенту, тому не `/:slug`.
 *
 * /platform  — сторінки платформи (`platform_pages`): список і правка
 * /bot       — екрани чату (`bot_scenarios`): список і правка
 *
 * Старий перегляд і редагування `scenarios` видалено 12.11.2026; ці два розділи
 * читають уже розділені таблиці.
 */
export const router = createBrowserRouter([
  {
    element: <AppShell />,
    children: [
      { index: true, element: <HomePage /> },
      { path: "platform", element: <PlatformPagesPage /> },
      { path: "features", element: <FeaturesPage /> },
      { path: "projects", element: <ProjectsPage /> },
      { path: "bot", element: <BotScenariosPage /> },
      { path: "users", element: <UsersPage /> },
      { path: "messages", element: <AccessRequestsPage /> },
      { path: "analytics", element: <AnalyticsPage /> },
      { path: "desk", element: <DeskPage /> },
      { path: "monitoring", element: <MonitoringPage /> },
      { path: "spending", element: <SpendingHubPage /> },
      { path: "spending/orgs", element: <SpendingOrgsPage /> },
      { path: "spending/payments", element: <SpendingPaymentsPage /> },
      { path: "spending/codes", element: <SpendingCodesPage /> },
      { path: "spending/recipients", element: <SpendingRecipientsPage /> },
      { path: "spending/sync", element: <SpendingSyncPage /> },
      // Сторінка-демо вантажиться ліниво: вхід в адмінку не має чекати на
      // полотно, яке відкривають зрідка (`npm run check:bundle`).
      {
        path: "style",
        lazy: () => import("../pages/style/StylePage").then((m) => ({ Component: m.StylePage })),
      },
      { path: "bot-settings", element: <BotSettingsPage /> },
      { path: "profile", element: <ProfilePage /> },
    ],
  },
]);
