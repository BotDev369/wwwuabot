/**
 * Проєкти (орендарі): формат ключа, його місце в deep link і ролі.
 *
 * Тенант — це проєкт клієнта, а не набір воркерів (D25). Ключ їде лише з
 * префіксом `p_`: у тому самому `start_param` живуть payload'и бота, і без
 * префікса вони ставали б «проєктом, якого немає».
 * @module @wwwuabot/shared/tenants
 */

/** Ключ головного проєкту: він є в кожній базі й описує платформу як вона є. */
export const DEFAULT_TENANT_KEY = "main";

/** Префікс ключа в deep link: `t.me/<бот>?startapp=p_<key>`. */
export const TENANT_START_PREFIX = "p_";

/**
 * Формат ключа: латиниця, цифри й дефіс, 2–32 символи.
 *
 * Перший символ — літера: ключ стає частиною адреси, і `1shop` читався б як
 * номер, а не як назва. Великі літери заборонені, бо адреса не мусить залежати
 * від регістру — нормалізацію робить `tenantKeyFromStartParam`.
 */
export const TENANT_KEY_RE = /^[a-z][a-z0-9-]{1,31}$/;

/** Роль людини в проєкті. */
export type TenantRole = "owner" | "member";

/** Усі ролі — одним списком, щоб перевірка й підписи не розходились. */
export const TENANT_ROLES: readonly TenantRole[] = ["owner", "member"];

/** Чи придатний рядок як ключ проєкту. */
export function isValidTenantKey(value: string): boolean {
  return TENANT_KEY_RE.test(value);
}

/**
 * Заголовок вибору спільноти на час сесії Mini App.
 *
 * `initData` везе `start_param` незмінним, тож без цього заголовка перемикання
 * всередині застосунку повертало б людину в спільноту, з якої вона прийшла.
 * Заголовок — прохання, а не право: сервер звіряє його з членством.
 */
export const TENANT_KEY_HEADER = "X-Tenant-Key";

/** Голий ключ (заголовок чи тіло) → нормалізований ключ; `null` — не ключ. */
export function parseTenantKey(value: string | null | undefined): string | null {
  if (!value) return null;
  const key = value.trim().toLowerCase();
  if (key === DEFAULT_TENANT_KEY) return key;
  return isValidTenantKey(key) ? key : null;
}

/** Ключ → те, що ставиться в `?startapp=`. */
export function tenantStartParam(key: string): string {
  return `${TENANT_START_PREFIX}${key}`;
}

/**
 * `start_param` → ключ проєкту, або `null`, якщо це не ключ.
 *
 * `null` — нормальний результат, а не помилка: у тому самому полі приходять
 * payload'и бота, і вони мусять іти своїм шляхом, а не відкривати «проєкт,
 * якого не існує» (404).
 */
export function tenantKeyFromStartParam(value: string | null | undefined): string | null {
  if (!value) return null;
  const raw = value.trim();
  if (!raw.startsWith(TENANT_START_PREFIX)) return null;

  const key = raw.slice(TENANT_START_PREFIX.length).trim().toLowerCase();
  return isValidTenantKey(key) ? key : null;
}

/** Чи є рядок роллю проєкту. */
export function isTenantRole(value: string): value is TenantRole {
  return (TENANT_ROLES as readonly string[]).includes(value);
}

/**
 * Тариф учасника проєкту — значення наявної колонки `users.tariff`.
 *
 * Окремої таблиці тарифів немає навмисно: тариф — це поле людини, а не нова
 * сутність. Керує ним власник проєкту (D42), і саме тому список значень живе
 * поруч із ролями: гейт і підписи мусять знати ті самі рядки.
 */
export type TenantTariff = "free" | "pro";

/** Усі тарифи — одним списком, як ролі й режими. */
export const TENANT_TARIFFS: readonly TenantTariff[] = ["free", "pro"];

/** Чи є рядок тарифом; усе інше не пишеться в колонку. */
export function isTenantTariff(value: unknown): value is TenantTariff {
  return typeof value === "string" && (TENANT_TARIFFS as readonly string[]).includes(value);
}

/**
 * Режим входу: `request` — за проханням, `open` — безкоштовний вступ.
 */
export type TenantJoinMode = "request" | "open";

/** Усі режими — одним списком, як ролі. */
export const TENANT_JOIN_MODES: readonly TenantJoinMode[] = ["request", "open"];

/**
 * Режим із рядка бази; усе невідоме — `request`: колонка, додана наявній
 * таблиці, приходить `NULL`, і «немає значення» мусить закривати вхід.
 */
export function tenantJoinMode(raw: unknown): TenantJoinMode {
  return raw === "open" ? "open" : "request";
}
