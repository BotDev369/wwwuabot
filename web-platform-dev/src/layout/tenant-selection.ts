/**
 * Обрана спільнота на час сесії Mini App: один ключ в `localStorage`, який
 * їде заголовком у кожен запит. Deep link сильніший за нього
 * (`adoptStartParamTenant`) — `initData` везе `start_param` незмінним.
 *
 * @module web-platform-dev/src/layout/tenant-selection
 */

import { readInitData } from "@wwwuabot/shared/security/telegram";
import { TENANT_KEY_HEADER, tenantKeyFromStartParam } from "@wwwuabot/shared/tenants";

/** Ключ сховища: той самий браузер, той самий вибір. */
const STORAGE_KEY = "wb.platform.tenant";

/** Обраний ключ; `null` — людина ще не вибирала. */
export function readTenantSelection(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY)?.trim() || null;
  } catch {
    // Приватний режим: вибір живе до перезавантаження, і це краще за падіння.
    return null;
  }
}

/** Запам'ятати вибір — перемикачем або deep link'ом. */
export function rememberTenantSelection(key: string): void {
  try {
    localStorage.setItem(STORAGE_KEY, key);
  } catch {
    // Сховище недоступне — вибір діє до перезавантаження.
  }
}

/** Заголовок вибору для запитів до `api-dev`; порожньо, доки вибору немає. */
export function tenantSelectionHeaders(): Record<string, string> {
  const key = readTenantSelection();
  return key ? { [TENANT_KEY_HEADER]: key } : {};
}

/**
 * Deep link сильніший за запам'ятований вибір: відкрили `p_<key>` — показуємо
 * саме цю спільноту. Викликається один раз, перед першим рендером.
 */
export function adoptStartParamTenant(): void {
  try {
    const startParam = new URLSearchParams(readInitData()).get("start_param");
    const key = tenantKeyFromStartParam(startParam);
    if (key) rememberTenantSelection(key);
  } catch {
    // `initData` не розбирається — вибір лишається як був.
  }
}
