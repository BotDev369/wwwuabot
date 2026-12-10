import type { Env } from "./shared/types";
import { decodePathSegment } from "./shared/url";
import { enforceAdminAccess } from "./shared/admin-gate";
import { enforcePlatformAccess } from "./shared/platform-gate";
import { enforceFeatureAccess } from "./shared/features";
import { handleAccess } from "./controllers/access.controller";
import { handleAccessRequest } from "./controllers/access-request.controller";
import { handleHealth, handleDeepHealth } from "./controllers/health.controller";
import { handlePreviewSession } from "./controllers/preview-session.controller";
import { matchMyDateRoute } from "./routes/mydate";
import { handleScenario } from "./controllers/scenarios.controller";
import {
  handleBotScenariosList,
  handleBotScenarioRead,
  handleBotScenarioCreate,
  handleBotScenarioUpdate,
  handlePlatformPagesList,
  handlePlatformPageRead,
} from "./controllers/scenarios-admin.controller";
import { handleSearchReindex } from "./controllers/search.controller";
import { matchKbRoute } from "./routes/kb";
import { matchScreensRoute } from "./routes/screens";
import { handleMyDates } from "./controllers/my-dates.controller";
import { handleAnalysisSets } from "./controllers/analysis-sets.controller";
import { matchBotSettingsRoute } from "./routes/bot-settings";
import { handleBotUsername } from "./controllers/bot-username.controller";
import {
  handleLogin,
  handleLogout,
  handleAuthCheck as handleCookieAuthCheck,
} from "./controllers/auth.controller";
import {
  handlePublicUser,
  handlePublicUsers,
  handleUserAbout,
  handleUserVisibility,
} from "./controllers/public-profile.controller";
import { handlePublicAds, handleUserAds } from "./controllers/ads.controller";
import {
  handleListUsers,
  handleReadUser,
  handleUserProfile,
  handleSetPlatformUsername,
  handleUpdateUser,
  handleDeleteUser,
  handleBlockUser,
  handleBulkUsers,
  handleUserMessage,
} from "./controllers/users.controller";
import { matchMessagesRoute } from "./routes/messages";
import { matchBotMessagesRoute } from "./routes/bot-messages";
import { matchAccessRequestAdminRoute } from "./routes/access-requests";
import { handleNotes, handleAdminNotes } from "./controllers/notes.controller";
import { matchDeskRoute } from "./routes/desk";
import { handleFavorites } from "./controllers/favorites.controller";
import { handleAssessments } from "./controllers/assessments.controller";
import { handleUserPages } from "./controllers/pages.controller";
import { handlePublicRedirect } from "./controllers/redirect.controller";
import { handlePublicResearch } from "./controllers/research.controller";
import { matchShopRoute } from "./routes/shop";
import { matchTrackersRoute } from "./routes/trackers";
import { handleContactLink, handleContacts } from "./controllers/contacts.controller";
import {
  handleMonitoringSummary,
  handleMonitoringCollect,
} from "./controllers/monitoring.controller";
import { matchEventsRoute } from "./routes/events";
import { matchSpendingRoute } from "./routes/spending";
import { handleUserEvent } from "./controllers/user-event.controller";
import { matchTenantsRoute } from "./routes/tenants";
import { matchFeaturesRoute } from "./routes/features";
import { matchCommunityRoute } from "./routes/community";
import { matchCommunitiesRoute } from "./routes/communities";

/**
 * Central router for the API worker.
 * Maps incoming requests to the appropriate controller.
 */
export async function handleRequest(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const { pathname } = url;

  // ── Health ──────────────────────────────────────────────────────
  // `/health` — живий воркер (без БД). `/health/deep` — живі залежності;
  // саме його має опитувати зовнішній монітор (див. health.controller.ts).
  if (pathname === "/health" || pathname === "/health/") {
    return handleHealth();
  }
  if (pathname === "/health/deep") {
    return handleDeepHealth(env);
  }

  // ── Єдиний адмін-гейт ─────────────────────────────────────────
  // Потрібно, бо api/ має власний публічний URL і доступний напряму, в обхід
  // web-admin. Це ЄДИНИЙ спосіб авторизувати адмін-дію: секретів у заголовках
  // (X-Admin-Secret, X-Bot-Token) не існує — див. docs/PROJECT_RULES.md §5 і §7.
  const deniedAdmin = await enforceAdminAccess(request, env, pathname);
  if (deniedAdmin) return deniedAdmin;

  // ── Єдиний гейт допуску ─────────────────────────────────────────
  // Платформа закрита за запрошеннями, входів два: чат і платформа. Правило
  // спільне, перевірка — до маршрутизації (`shared/platform-gate.ts`).
  const denied = await enforcePlatformAccess(request, env, pathname);
  if (denied) return denied;

  // ── Фічі проєкту ─────────────────────────────────────────────
  // Вимкнена фіча мусить зникнути з усіх трьох боків (меню, API, бот), а не
  // лише з меню: інакше прямий запит повертав би те, чого проєкт не бачить.
  const deniedFeature = await enforceFeatureAccess(request, env, pathname);
  if (deniedFeature) return deniedFeature;

  // ── Сесія прев'ю (лише dev) ─────────────────────────────────────
  // Сторінку треба подивитися поза Telegram, де `initData` не існує. Підписує
  // її воркер, у якого є токен; поза `dev` шлях віддає 404
  // (`controllers/preview-session.controller.ts`).
  if (pathname === "/api/dev/preview-session" && request.method === "GET") {
    return handlePreviewSession(request, env);
  }

  // ── Налаштування бота (вебхук, ім'я) ────────────────────────────
  const botSettings = matchBotSettingsRoute(request, env, pathname);
  if (botSettings) return botSettings;

  // ── Ім'я бота для платформи ────────────────────────────────────
  // Не під `/api/bot/`: там адмін-гейт за cookie, а Mini App приходить із
  // підписаним `initData` — і діставав би 401 замість імені для діплінка.
  if (pathname === "/api/user/bot" && request.method === "GET") {
    return handleBotUsername(env);
  }

  // ── Проєкти (орендарі) ──────────────────────────────────────────
  // Один домен — один модуль (`routes/tenants.ts`): який проєкт зараз, які є
  // й заведення нового. Ключ приходить із підписаного `initData`
  // (`?startapp=p_<key>`), а членство перевіряє `shared/tenant.ts`.
  const tenants = matchTenantsRoute(request, env, pathname);
  if (tenants) return tenants;

  // Перемикачі фіч — частина проєкту, тож поруч із ним: `?tenant=<key>`.
  const features = matchFeaturesRoute(request, env, pathname);
  if (features) return features;

  // Головна спільноти й фічі, які власник вмикає сам (P2–P3).
  const community = matchCommunityRoute(request, env, pathname);
  if (community) return community;

  // Каталог спільнот і вступ одним дотиком (P4).
  const communities = matchCommunitiesRoute(request, env, pathname);
  if (communities) return communities;

  // MyDate — одним модулем (`routes/mydate.ts`), як трекери й переписка.
  const mydate = matchMyDateRoute(request, env, pathname);
  if (mydate) return mydate;

  // ── Scenario by slug ────────────────────────────────────────────
  if (pathname.startsWith("/api/scenario/")) {
    const slug = decodePathSegment(pathname.replace("/api/scenario/", ""));
    if (slug === null) return badRequest();
    return handleScenario(request, env, slug);
  }

  const screens = matchScreensRoute(request, env, pathname);
  if (screens) return screens;

  // ── My-Dates CRUD ───────────────────────────────────────────────
  if (pathname === "/api/my-dates") {
    return handleMyDates(request, env);
  }

  // ── Набори для співставлення: склад, а не значення ──────────────
  if (pathname === "/api/analysis-sets") {
    return handleAnalysisSets(request, env);
  }

  // ── Notes: нотатки людини (ідентичність із підписаного initData) ─
  if (pathname === "/api/favorites") {
    return handleFavorites(request, env);
  }

  // ── Трекери: стрічка, записи дня, групи й дві поверхні на читання ──
  // Один домен — один модуль (`api-dev/src/routes/trackers.ts`): коли додались
  // групи й копія пачкою, список шляхів перетнув межу файлу (`docs/PROJECT_RULES.md` §3).
  const trackers = matchTrackersRoute(request, env, pathname);
  if (trackers) return trackers;

  if (pathname === "/api/notes") {
    return handleNotes(request, env);
  }

  // ── Contacts: контакти людини (екран «Контакти») ───────────────
  if (pathname === "/api/contacts") {
    return handleContacts(request, env);
  }
  // Лінк — окрема дія, а не поле форми: його складає сервер, і старий лінк
  // перестає працювати тим самим дотиком.
  if (pathname === "/api/contacts/link" && request.method === "POST") {
    return handleContactLink(request, env);
  }

  // ── Messages: переписка між людьми (не бот) ───────────────────
  // Один домен — один модуль шляхів (`routes/messages.ts`), щоб роутер лишався
  // списком доменів, а не переліком десятка дій одного з них.
  const messages = matchMessagesRoute(request, env, pathname);
  if (messages) return messages;

  // ── Admin: Cookie Auth ─────────────────────────────────────────
  if (pathname === "/auth/login" && request.method === "POST") {
    return handleLogin(request, env);
  }
  if (pathname === "/auth/logout" && request.method === "POST") {
    return handleLogout();
  }
  if (pathname === "/auth/check") {
    return handleCookieAuthCheck(request, env);
  }

  // ── Admin: контент — бот і платформа окремо ───────────────────
  if (pathname === "/api/admin/bot-scenarios" && request.method === "GET") {
    return handleBotScenariosList(request, env);
  }
  if (pathname === "/api/admin/bot-scenarios/read" && request.method === "POST") {
    return handleBotScenarioRead(request, env);
  }
  if (pathname === "/api/admin/bot-scenarios/create" && request.method === "POST") {
    return handleBotScenarioCreate(request, env);
  }
  if (pathname === "/api/admin/bot-scenarios/update" && request.method === "POST") {
    return handleBotScenarioUpdate(request, env);
  }
  if (pathname === "/api/admin/platform-pages" && request.method === "GET") {
    return handlePlatformPagesList(request, env);
  }
  if (pathname === "/api/admin/platform-pages/read" && request.method === "POST") {
    return handlePlatformPageRead(request, env);
  }
  // Пошук: індекс переписують зміни товарів і сторінок, а цей шлях — для
  // контентних міграцій, де «збереження» не існує.
  if (pathname === "/api/admin/search/reindex" && request.method === "POST") {
    return handleSearchReindex(request, env);
  }

  const kb = matchKbRoute(request, env, pathname);
  if (kb) return kb; // база знань
  // ── Admin: Users CRUD ──────────────────────────────────────────
  if (pathname === "/api/admin/users/list" && request.method === "GET") {
    return handleListUsers(request, env);
  }
  if (pathname === "/api/admin/users/read" && request.method === "POST") {
    return handleReadUser(request, env);
  }
  if (pathname === "/api/admin/users/update" && request.method === "POST") {
    return handleUpdateUser(request, env);
  }
  if (pathname === "/api/admin/users/delete" && request.method === "POST") {
    return handleDeleteUser(request, env);
  }
  if (pathname === "/api/admin/users/block" && request.method === "POST") {
    return handleBlockUser(request, env);
  }
  if (pathname === "/api/admin/users/bulk" && request.method === "POST") {
    return handleBulkUsers(request, env);
  }
  if (pathname === "/api/admin/users/message" && request.method === "POST") {
    return handleUserMessage(request, env);
  }
  // Переписка з ботом — частина картки користувача, тож і шлях під нею.
  const botMessages = matchBotMessagesRoute(request, env, pathname);
  if (botMessages) return botMessages;

  // ── Admin: Notes (нотатки про проєкт; власник — акаунт сесії) ───
  if (pathname === "/api/admin/notes") {
    return handleAdminNotes(request, env);
  }

  const desk = matchDeskRoute(request, env, pathname);
  if (desk) return desk;

  // ── Admin: пошта про звернення зі сторінки відмови ─────────────
  // Список, створення, правка й видалення — усі під адмін-гейтом, як і сам
  // домен (`routes/access-requests.ts`).
  const accessRequests = matchAccessRequestAdminRoute(request, env, pathname);
  if (accessRequests) return accessRequests;

  // ── Admin: Моніторинг (зрізи показників проєкту) ───────────────
  // Читання дешеве, а збір — ні (архів гілки + GitHub API): різні шляхи.
  if (pathname === "/api/admin/monitoring/summary" && request.method === "GET") {
    return handleMonitoringSummary(request, env);
  }
  if (pathname === "/api/admin/monitoring/collect" && request.method === "POST") {
    return handleMonitoringCollect(request, env);
  }

  // ── Admin: журнал дій людей ────────────────────────────────────
  const events = matchEventsRoute(request, env, pathname);
  if (events) return events;

  // ── Admin: Є-data (зібране; розклад, а не запит) ────────────────
  const spending = matchSpendingRoute(request, env, pathname);
  if (spending) return spending;

  // ── Допуск: «чи бачу я платформу» ──────────────────────────────
  if (pathname === "/api/user/access" && request.method === "GET") {
    return handleAccess(request, env);
  }

  // ── Допуск: «написати адміну» ──────────────────────────────────
  // Сторінка відмови мусить мати вихід: людині, якій відмовили, має бути де
  // сказати «ось моє питання». Тому це другий (і останній) шлях поза гейтом,
  // який пише; підпис `initData` тут обов'язковий — інакше рядок був би
  // нічий.
  if (pathname === "/api/user/access-request" && request.method === "POST") {
    return handleAccessRequest(request, env);
  }

  // ── Подія людини: «відкрив екран» із оболонки ──────────────────
  if (pathname === "/api/user/event" && request.method === "POST") {
    return handleUserEvent(request, env);
  }

  // ── Public: User Profile (for web-platform conditional rendering) ──
  // Ідентичність — з підписаного `initData`, тож префікс не потребує
  // адмін-гейта. `/api/user/username` — дія користувача над **своїм** ім'ям.
  if (pathname === "/api/user/profile" && request.method === "GET") {
    return handleUserProfile(request, env);
  }
  if (pathname === "/api/user/username" && request.method === "POST") {
    return handleSetPlatformUsername(request, env);
  }
  // Публічність профілю: «Про себе» і набір відкритих полів — дії людини над
  // **своїм** рядком, тож ідентичність та сама (підписаний `initData`).
  if (pathname === "/api/user/about" && request.method === "POST") {
    return handleUserAbout(request, env);
  }
  if (pathname === "/api/user/visibility" && request.method === "POST") {
    return handleUserVisibility(request, env);
  }
  // Самооцінка («Розвиток»): історія результатів і прийом проходження. Бал
  // рахує сервер, клієнт надсилає лише номери обраних варіантів.
  if (pathname === "/api/user/assessments") {
    return handleAssessments(request, env);
  }
  // Оголошення людини: `GET` — свої (з чернетками), `POST` — зберегти,
  // `DELETE` — прибрати своє. Власника додає сервер із підписаного `initData`.
  if (pathname === "/api/user/ads") {
    return handleUserAds(request, env);
  }
  // Сторінки людини — рядки `scenarios` з власником: `GET` — свої (разом із
  // приватними), `POST` — зберегти, `DELETE` — прибрати. Публічність тут не
  // запит, а колонка: її відбирає `WHERE` у сервісі.
  if (pathname === "/api/user/pages") {
    return handleUserPages(request, env);
  }

  // ── Магазин ───────────────────────────────────────────────────
  // Товари, файли, замовлення й статуси — один домен, тож і один модуль:
  // власні шляхи (ідентичність із підписаного `initData`) і публічні (каталог,
  // сам файл, замовлення за адресою магазину) живуть поруч
  // (`api-dev/src/routes/shop.ts`).
  const shop = matchShopRoute(request, env, pathname);
  if (shop) return shop;

  // ── Публічне (без авторизації) ─────────────────────────────────
  // У ці вибірки дивляться без входу, а видимість кожного рядка вже
  // відібрана в запиті до бази, а не тут.
  if (pathname === "/api/public/users" && request.method === "GET") {
    return handlePublicUsers(request, env);
  }
  if (pathname.startsWith("/api/public/users/") && request.method === "GET") {
    const id = decodePathSegment(pathname.replace("/api/public/users/", ""));
    if (id === null) return badRequest();
    return handlePublicUser(request, env, id);
  }
  // Дошка оголошень — теж публічна: показане відбирає запит до бази.
  if (pathname === "/api/public/ads" && request.method === "GET") {
    return handlePublicAds(request, env);
  }
  // Куди веде стара адреса — питає веб-воркер, щоб віддати 301 до застосунку
  // (`web-platform-dev/src/worker.ts`). Питає без підпису: відповідь — лише
  // шлях, а «чи є така сторінка» вирішує вже `handleScenario`.
  if (pathname === "/api/public/redirect" && request.method === "GET") {
    return handlePublicRedirect(request, env);
  }
  // Каталог дослідження — без власника: ні імен, ні приватних сторінок, лише
  // те, що й так видно на лендінгу.
  if (pathname === "/api/public/research" && request.method === "GET") {
    return handlePublicResearch(request, env);
  }

  // ── 404 ─────────────────────────────────────────────────────────
  return new Response("Not Found", { status: 404 });
}

/**
 * 400 для некоректного кодування в шляху (див. `decodePathSegment`).
 *
 * Навмисно без деталей: кодують шлях клієнти, а не користувач, тож
 * підказувати нічого — досить того, що це помилка клієнта, а не збій.
 */
function badRequest(): Response {
  return new Response("Bad Request", { status: 400 });
}
