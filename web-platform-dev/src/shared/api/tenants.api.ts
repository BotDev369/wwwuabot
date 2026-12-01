/**
 * Спільноти людини: список читає перемикач, вибір пише він же. Право на
 * спільноту перевіряє сервер, а не браузер.
 *
 * @module web-platform-dev/src/shared/api/tenants.api
 */

import { DEFAULT_TENANT_KEY } from "@wwwuabot/shared/tenants";
import { apiFetchRaw } from "./client";

/** Спільнота в перемикачі: назва, ключ і роль людини в ній. */
export interface MyTenant {
  id: number;
  key: string;
  name: string;
  role: string;
}

/** Відповідь списку: мої спільноти й та, у якій я зараз. */
export interface MyTenants {
  tenants: MyTenant[];
  current: string;
}

/** Код помилки з тіла; порожньо — тіло не наше. */
async function errorCode(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { error?: unknown };
    return typeof body.error === "string" ? body.error : "";
  } catch {
    return "";
  }
}

/** Мої спільноти; збій мережі — виняток, бо без списку перемикача немає. */
export async function fetchMyTenants(): Promise<MyTenants> {
  const response = await apiFetchRaw("/api/user/tenants");
  if (!response.ok) throw new Error(`HTTP ${response.status}`);

  const body = (await response.json()) as { tenants?: MyTenant[]; current?: string };
  return { tenants: body.tenants ?? [], current: body.current ?? DEFAULT_TENANT_KEY };
}

/** Обрати спільноту: сервер зберігає вибір, а не лише відповідає «ок». */
export async function selectTenant(key: string): Promise<void> {
  const response = await apiFetchRaw("/api/user/tenant/select", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ key }),
  });
  if (response.ok) return;

  throw new Error((await errorCode(response)) || `HTTP ${response.status}`);
}
