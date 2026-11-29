/**
 * Фільтр журналу за проєктом — один фрагмент SQL на всі читання. `NULL` у
 * `tenant_id` — головний проєкт (старі рядки й події без ключа), тож його умова
 * включає `IS NULL`.
 *
 * @module api-dev/src/services/events-tenant
 */

/** Проєкт вибірки й номер головного — щоб відрізнити «фільтр» від «усе». */
export interface TenantScope {
  tenantId: number;
  mainId: number;
}

/**
 * `AND`-умова для запиту; порожній рядок — без фільтра (усі проєкти).
 *
 * `alias` — псевдонім таблиці в запиті; без нього SQL не знає, чиє поле.
 */
export function tenantClause(
  alias: string,
  scope: TenantScope | null,
): { sql: string; values: number[] } {
  if (!scope) return { sql: "", values: [] };
  const field = `${alias}.tenant_id`;
  if (scope.tenantId === scope.mainId) {
    return { sql: `(${field} = ? OR ${field} IS NULL)`, values: [scope.tenantId] };
  }
  return { sql: `${field} = ?`, values: [scope.tenantId] };
}
