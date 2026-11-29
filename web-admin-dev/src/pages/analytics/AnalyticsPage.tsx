/**
 * «Аналітика» — журнал дій людей у боті й на платформі: два режими, спільний
 * діапазон. Шапка — два ряди одного закріпленого блока (назва з діями,
 * зведення), між ними немає шва. Правила — `docs/EVENTS.md`.
 *
 * @module web-admin-dev/src/pages/analytics/AnalyticsPage
 */

import type { ReactElement } from "react";
import { Icon, type IconName } from "@wwwuabot/shared";
import type { EventMatrix } from "@wwwuabot/shared/events";
import { currentSessionSide } from "../../shared/api/session-side";
import { GlobalScopeBadge } from "../tenant/GlobalScopeBadge";
import { clockStamp, fillLabel, matrixDayNumber, matrixWeekday, userLabel } from "./analytics-view";
import { CleanupModal } from "./CleanupModal";
import { EventRows } from "./EventRows";
import { PeriodModal } from "./PeriodModal";
import { ProjectFilter } from "./ProjectFilter";
import { ProjectsView } from "./ProjectsView";
import labels from "./analytics-labels.json";
import { useAnalytics } from "./useAnalytics";

/**
 * Таблиця динаміки: рядок — місце, стовпчик — день, клітинка — скільки разів.
 *
 * Так само, як у трекерах: числа стоять під своїми датами, тож видно не
 * «скільки всього», а коли саме це відбувалося. Порожня клітинка — не нуль, а
 * «цього дня не було»: око чіпляється за значення, а не за нулі.
 */
function MatrixTable({ matrix }: { matrix: EventMatrix }): ReactElement {
  const first = matrix.days[0];
  // Діапазон довший за таблицю: числа стосуються лише показаних днів.
  const clipped = first !== undefined && first !== matrix.from.slice(0, 10);

  return (
    <div className="ana-matrix">
      <table className="ana-matrix-table">
        <thead>
          <tr>
            <th className="ana-matrix-head" scope="col" />
            {matrix.days.map((day) => (
              <th key={day} className="ana-matrix-head" scope="col">
                <span className="ana-matrix-weekday">{matrixWeekday(day)}</span>
                <span className="ana-matrix-date">{matrixDayNumber(day)}</span>
              </th>
            ))}
            <th className="ana-matrix-head" scope="col">
              Усього
            </th>
          </tr>
        </thead>
        <tbody>
          {matrix.rows.map((row) => (
            <tr key={row.key} className={`ana-matrix-row ana-matrix-row--${row.kind}`}>
              <th className="ana-matrix-label" scope="row">
                {row.label}
              </th>
              {row.counts.map((count, position) => (
                <td key={matrix.days[position] ?? position} className="ana-matrix-value">
                  {count === 0 ? "" : count}
                </td>
              ))}
              <td className="ana-matrix-total">{row.total}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {clipped && (
        <p className="ana-note">
          {fillLabel(labels.matrixClipped, {
            from: first ?? "",
            to: matrix.days[matrix.days.length - 1] ?? "",
          })}
        </p>
      )}
    </div>
  );
}

/** Зведення: одна смуга, чотири рівні клітинки — число й знак, підпис у підказці. */
interface StatCell {
  key: string;
  icon: IconName;
  hint: string;
  value: number | undefined;
}

export function AnalyticsPage(): ReactElement {
  const a = useAnalytics();
  const side = currentSessionSide();
  const users = a.summary?.users ?? [];

  const stats: StatCell[] = [
    { key: "events", icon: "pulse", hint: "подій", value: a.summary?.total },
    { key: "users", icon: "users", hint: "людей", value: a.summary?.usersTotal },
    { key: "bot", icon: "bot", hint: "у боті", value: a.summary?.bySurface?.bot },
    {
      key: "platform",
      icon: "mobile",
      hint: "на платформі",
      value: a.summary?.bySurface?.platform,
    },
  ];

  return (
    <>
      <div className="ana-page">
        <header className="ana-pinned">
          <div className="ana-head">
            {/* Матеріал задає `h1` 400 — назва екрана мусить переважати числа
                зведення, тож вага живе на вкладеному вузлі. */}
            <h1 className="wb-page-title">
              <span className="ana-head-title">Аналітика</span>
            </h1>
            <GlobalScopeBadge />
            <div className="ana-actions">
              {/* Режими — знаки: підпис читається з підказки й `aria-label`, а
                  місце лишається списку. */}
              <div className="ana-mode" role="tablist" aria-label="Режим перегляду">
                <button
                  type="button"
                  role="tab"
                  aria-selected={a.mode === "users"}
                  aria-label="По користувачах"
                  className={`ana-mode-btn${a.mode === "users" ? " ana-mode-btn--active" : ""}`}
                  onClick={() => a.setMode("users")}
                >
                  <Icon name="user" size={16} />
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={a.mode === "time"}
                  aria-label="За часом"
                  className={`ana-mode-btn${a.mode === "time" ? " ana-mode-btn--active" : ""}`}
                  onClick={() => a.setMode("time")}
                >
                  <Icon name="clock" size={16} />
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={a.mode === "matrix"}
                  aria-label="Таблиця"
                  className={`ana-mode-btn${a.mode === "matrix" ? " ana-mode-btn--active" : ""}`}
                  onClick={() => a.setMode("matrix")}
                >
                  <Icon name="expand" size={16} />
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={a.mode === "projects"}
                  aria-label={labels.projectsMode}
                  className={`ana-mode-btn${a.mode === "projects" ? " ana-mode-btn--active" : ""}`}
                  onClick={() => a.setMode("projects")}
                >
                  <Icon name="globe" size={16} />
                </button>
              </div>
              <ProjectFilter value={a.tenantKey} projects={a.projects} onChange={a.setTenant} />
              {/* Період — кнопка, а не ряд чипів: обране вона й називає. */}
              <button
                type="button"
                className="wb-btn wb-btn-secondary ana-period-btn"
                onClick={a.openPeriod}
                aria-haspopup="dialog"
              >
                <Icon name="calendar" size={16} />
                <span>{a.periodText}</span>
              </button>
              <div className="ana-tools">
                <button
                  type="button"
                  className="wb-btn wb-btn-secondary ana-icon-btn"
                  onClick={a.reload}
                  disabled={a.loading}
                  aria-busy={a.loading}
                  aria-label={a.loading ? "Оновлюю…" : "Оновити"}
                >
                  <Icon name="refresh" size={16} />
                </button>
                {side !== "buffy" && (
                  <button
                    type="button"
                    className="wb-btn wb-btn-secondary ana-icon-btn"
                    onClick={a.openCleanup}
                    aria-label="Очистити журнал"
                  >
                    <Icon name="trash" size={16} />
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="ana-stats" role="group" aria-label="Зведення за діапазон">
            {stats.map((stat) => (
              <span
                key={stat.key}
                className="ana-stat"
                title={stat.hint}
                aria-label={`${stat.hint}: ${stat.value ?? "немає даних"}`}
              >
                <Icon name={stat.icon} size={16} />
                <span className="ana-stat-value">{stat.value ?? "—"}</span>
              </span>
            ))}
          </div>
        </header>

        <div className="ana-body">
          {a.updatedAt !== null && !a.loading && (
            <p className="ana-updated" role="status">
              оновлено о {clockStamp(a.updatedAt)}
            </p>
          )}

          {a.error && (
            <p className="ana-error" role="alert">
              {a.error}
            </p>
          )}

          {a.loading && !a.summary && <p className="ana-loading">Завантаження журналу…</p>}

          {a.summary &&
            a.mode === "matrix" &&
            a.matrix &&
            (a.matrix.rows.length === 0 ? (
              <p className="ana-empty">
                {a.tenantKey ? labels.tableEmptyProject : labels.tableEmpty}
              </p>
            ) : (
              <MatrixTable matrix={a.matrix} />
            ))}

          {a.summary && a.mode === "projects" && (
            <ProjectsView
              projects={a.projects}
              places={a.places}
              placesTotal={a.placesTotal}
              now={a.now}
              tenantKey={a.tenantKey}
              onOpen={a.setTenant}
              onBack={() => a.setTenant(null)}
            />
          )}

          {a.summary && a.mode === "users" && (
            <>
              <ul className="ana-users">
                {users.length === 0 && <li className="ana-empty">Подій за цей час немає</li>}
                {users.map((user) => {
                  const open = a.expandedUserId === user.userId;
                  const items = a.userEvents[user.userId] ?? [];
                  const total = a.userTotals[user.userId] ?? 0;
                  return (
                    <li className="ana-user" key={user.userId}>
                      {/* Закритий акордеон — лише ім'я й хендл: номер людині
                          нічого не каже, а місце в рядку займає. */}
                      <button
                        type="button"
                        className="ana-user-head"
                        aria-expanded={open}
                        onClick={() => a.toggleUser(user.userId)}
                      >
                        <span className="ana-user-name">{userLabel(user)}</span>
                        {user.username && <span className="ana-user-meta">@{user.username}</span>}
                        <span className="ana-user-count">{user.count}</span>
                        <Icon name={open ? "chevron-down" : "chevron-right"} size={16} />
                      </button>

                      {open && (
                        <div className="ana-user-body">
                          <p className="ana-user-id">ID {user.userId}</p>
                          {a.loadingUser === user.userId ? (
                            <p className="ana-loading">Завантаження дій…</p>
                          ) : (
                            <>
                              <EventRows
                                events={items}
                                showUser={false}
                                projectName={a.tenantKey === null ? a.projectName : undefined}
                              />
                              {total > items.length && (
                                <p className="ana-note">
                                  Показано перші {items.length} з {total} — звузьте діапазон.
                                </p>
                              )}
                            </>
                          )}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
              {users.length < a.summary.usersTotal && (
                <p className="ana-note">
                  {fillLabel(labels.usersShown, {
                    shown: users.length,
                    total: a.summary.usersTotal,
                  })}
                </p>
              )}
            </>
          )}

          {a.summary && a.mode === "time" && (
            <>
              <EventRows
                events={a.events}
                projectName={a.tenantKey === null ? a.projectName : undefined}
              />
              {a.events.length < a.listTotal && (
                <button
                  type="button"
                  className="wb-btn wb-btn-secondary ana-more"
                  onClick={() => void a.loadMore()}
                  disabled={a.loadingMore}
                >
                  {a.loadingMore ? "Завантаження…" : "Показати ще"}
                </button>
              )}
              <p className="ana-note">
                Показано {a.events.length} з {a.listTotal}
              </p>
            </>
          )}
        </div>
      </div>

      {a.periodOpen && (
        <PeriodModal
          period={a.period}
          from={a.rangeInput.from}
          to={a.rangeInput.to}
          onPreset={a.applyPreset}
          onApply={a.applyRange}
          onClose={a.closePeriod}
        />
      )}

      {a.cleanupOpen && (
        <CleanupModal
          range={a.range}
          tenantKey={a.tenantKey}
          projects={a.projects}
          onClose={a.closeCleanup}
          onDeleted={a.reload}
        />
      )}
    </>
  );
}
