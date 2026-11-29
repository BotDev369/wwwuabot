/**
 * Фільтр журналу за проєктом — один фрагмент SQL на всі читання; у читаннях за
 * діапазоном дати стоять у кожній гілці `OR` (`tenantRangeClause`). `NULL` у
 * `tenant_id` — головний проєкт: старі рядки й події без ключа, тож його умова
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

/**
 * `WHERE`-фрагмент для читань за діапазоном: дати й проєкт одним шматком.
 *
 * У головного проєкту межа дат стоїть **усередині** кожної гілки `OR`. Винесена
 * назовні, вона не потрапляє в пошук по `idx_user_events_tenant_time`, і SQLite
 * читає всю історію проєкту замість діапазону — у добі це дорожче за читання
 * без фільтра взагалі.
 */
export function tenantRangeClause(
  alias: string,
  scope: TenantScope | null,
  range: { from: string; to: string },
): { sql: string; values: (string | number)[] } {
  const time = `${alias}.created_at BETWEEN ? AND ?`;
  if (!scope) return { sql: time, values: [range.from, range.to] };
  if (scope.tenantId === scope.mainId) {
    const field = `${alias}.tenant_id`;
    return {
      sql: `((${field} = ? AND ${time}) OR (${field} IS NULL AND ${time}))`,
      values: [scope.tenantId, range.from, range.to, range.from, range.to],
    };
  }
  return {
    sql: `(${alias}.tenant_id = ? AND ${time})`,
    values: [scope.tenantId, range.from, range.to],
  };
}
