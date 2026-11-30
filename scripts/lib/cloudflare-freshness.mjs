/**
 * Свіжість воркерів очима Cloudflare: коли саме Cloudflare створив деплой.
 *
 * **Навіщо.** GitHub Actions API відповідав 401 (протермінований токен), і
 * `check:deploy` оголошував «деплой не підтверджено» — неправду про прод.
 * Cloudflare знає час деплою сам, без GitHub, тож це друге незалежне джерело.
 *
 * **Межа.** Cloudflare не знає git SHA: свіжість доводить «воркер оновлено
 * після цього коміта», а не «задеплоєно саме цей коміт». Привʼязку до SHA дає
 * лише GitHub, тому він лишається першим джерелом.
 * @module scripts/lib/cloudflare-freshness
 */

/** Воркери, які деплоїть `Deploy`: без жодного з них пуш не поїхав. */
export const DEPLOY_SCRIPTS = ["bot-dev", "api-dev", "web-admin-dev", "web-platform-dev"];

/** Допуск на різницю годинників між комітом і Cloudflare. */
export const CLOCK_SKEW_MS = 60_000;

/**
 * API віддає `{ result: { deployments: [...] } }`, а не масив: без цієї форми
 * `newestOf` отримував об'єкт і падав ще до перевірки свіжості.
 */
export function listOf(result) {
  if (Array.isArray(result)) return result;
  return Array.isArray(result?.deployments) ? result.deployments : [];
}

/** Найновіший деплой з відповіді API або `null`, якщо історія порожня. */
export function newestOf(deployments) {
  let newest = null;
  for (const one of deployments ?? []) {
    const createdOn = one?.created_on;
    if (typeof createdOn !== "string" || Number.isNaN(Date.parse(createdOn))) continue;
    const candidate = {
      id: String(one.id ?? ""),
      createdOn,
      version: one.versions?.[0]?.version_id ?? null,
    };
    if (!newest || Date.parse(createdOn) > Date.parse(newest.createdOn)) newest = candidate;
  }
  return newest;
}

/**
 * Деплой створено після коміта (з допуском на годинники)?
 * `true` — так, це свіжий воркер; `false` — він старіший за пуш.
 */
export function isFresh(createdOn, sinceMs) {
  const at = Date.parse(createdOn);
  return Number.isFinite(at) && at >= sinceMs - CLOCK_SKEW_MS;
}

/** Найновіший деплой скрипта; помилка Cloudflare — теж помилка, без вигадок. */
export async function readNewest(script, { token, account, fetchImpl = fetch }) {
  const url =
    `https://api.cloudflare.com/client/v4/accounts/${account}/workers/scripts/` +
    `${encodeURIComponent(script)}/deployments?per_page=20`;
  const res = await fetchImpl(url, { headers: { Authorization: `Bearer ${token}` } });
  const body = await res.json().catch(() => null);
  const reason = body?.errors?.[0]?.message;
  if (!res.ok || body?.success !== true) {
    throw new Error(`Cloudflare ${script}: ${res.status}${reason ? ` — ${reason}` : ""}`);
  }
  const newest = newestOf(listOf(body.result));
  if (!newest) throw new Error(`Cloudflare ${script}: в історії немає жодного деплою`);
  return newest;
}
