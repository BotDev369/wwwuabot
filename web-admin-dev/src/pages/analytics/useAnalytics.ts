/**
 * Стан екрана «Аналітика»: діапазон, режим, зведення й список.
 *
 * Розгорнутий рядок тягне події людини окремо: інакше відкриття екрана
 * приносило б тисячі рядків, з яких видно один екран (docs/PROJECT_RULES.md §3).
 *
 * @module web-admin-dev/src/pages/analytics/useAnalytics
 */

import { useCallback, useEffect, useState } from "react";
import type {
  EventMatrix,
  EventPlace,
  EventProjectSummary,
  EventSummary,
  UserEvent,
} from "@wwwuabot/shared/events";
import {
  fetchEventPlaces,
  fetchEventProjects,
  fetchEvents,
  fetchEventMatrix,
  fetchEventSummary,
} from "../../shared/api/events.api";
import {
  EVENT_PAGE_SIZE,
  mergeEvents,
  presetRange,
  periodLabel,
  presetWindowHours,
  projectNameOf,
  rangeFromInputs,
  readAnalyticsView,
  refreshRange,
  rememberAnalyticsView,
  toDateTimeInput,
  type AnalyticsMode,
  type AnalyticsPeriod,
  type EventPresetKey,
  type EventRangeInput,
} from "./analytics-view";

export type { AnalyticsPeriod } from "./analytics-view";

export interface AnalyticsState {
  mode: AnalyticsMode;
  setMode: (mode: AnalyticsMode) => void;
  period: AnalyticsPeriod;
  /** Проєкт вибірки; `null` — усі проєкти. */
  tenantKey: string | null;
  setTenant: (key: string | null) => void;
  applyPreset: (key: EventPresetKey) => void;
  /** Межі поточного діапазону для полів модалки. */
  rangeInput: { from: string; to: string };
  /** Підпис обраного періоду — його показує кнопка, що відкриває модалку. */
  periodText: string;
  periodOpen: boolean;
  openPeriod: () => void;
  closePeriod: () => void;
  applyRange: (from: string, to: string) => void;
  range: EventRangeInput;
  summary: EventSummary | null;
  /** Динаміка по днях — лише в режимі таблиці. */
  matrix: EventMatrix | null;
  /** Активність проєктів — для селекта й режиму «Проєкти». */
  projects: EventProjectSummary[];
  /** Проєкт події словами — щоб рядок журналу називав простір. */
  projectName: (tenantId: number | null) => string | null;
  /** Останнє місце людей вибраного проєкту. */
  places: EventPlace[];
  /** Скільки людей у проєкті всього — `places` може бути коротшим. */
  placesTotal: number;
  /** Час останнього читання місць: свіжість рахується від нього, а не під час рендера. */
  now: number;
  events: UserEvent[];
  listTotal: number;
  expandedUserId: number | null;
  userEvents: Record<number, UserEvent[]>;
  userTotals: Record<number, number>;
  loading: boolean;
  loadingUser: number | null;
  loadingMore: boolean;
  updatedAt: number | null;
  error: string | null;
  cleanupOpen: boolean;
  openCleanup: () => void;
  closeCleanup: () => void;
  reload: () => void;
  toggleUser: (userId: number) => void;
  loadMore: () => Promise<void>;
}

export function useAnalytics(): AnalyticsState {
  // Один знімок на монтування: перезавантаження вкладки не має закривати
  // акордеон і повертати режим до типового.
  const [restored] = useState(readAnalyticsView);
  const [mode, setMode] = useState<AnalyticsMode>(restored?.mode ?? "users");
  const [period, setPeriod] = useState<AnalyticsPeriod>(restored?.period ?? "day");
  const [range, setRange] = useState<EventRangeInput>(
    restored?.range ?? presetRange(presetWindowHours("day")),
  );
  const [tenantKey, setTenantKey] = useState<string | null>(restored?.tenantKey ?? null);
  const [projects, setProjects] = useState<EventProjectSummary[]>([]);
  const [places, setPlaces] = useState<EventPlace[]>([]);
  const [placesTotal, setPlacesTotal] = useState(0);
  const [now, setNow] = useState(0);
  const [periodOpen, setPeriodOpen] = useState(false);

  const [summary, setSummary] = useState<EventSummary | null>(null);
  const [matrix, setMatrix] = useState<EventMatrix | null>(null);
  const [events, setEvents] = useState<UserEvent[]>([]);
  const [listTotal, setListTotal] = useState(0);
  const [expandedUserId, setExpandedUserId] = useState<number | null>(
    restored?.expandedUserId ?? null,
  );
  const [userEvents, setUserEvents] = useState<Record<number, UserEvent[]>>({});
  const [userTotals, setUserTotals] = useState<Record<number, number>>({});

  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cleanupOpen, setCleanupOpen] = useState(false);
  const [refreshToken, setRefreshToken] = useState(0);
  const [userRequestToken, setUserRequestToken] = useState(0);
  const [settledUserRequest, setSettledUserRequest] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      // Проєкти тягнуться завжди: з них складається селект, навіть коли
      // дивимось «усі». Один груповий запит — дешевший за другий екран.
      const [next, projectList] = await Promise.all([
        fetchEventSummary(range, tenantKey),
        fetchEventProjects(range),
      ]);
      setSummary(next);
      setProjects(projectList.projects);

      if (mode === "time") {
        const list = await fetchEvents({ ...range, limit: EVENT_PAGE_SIZE, tenant: tenantKey });
        setEvents(list.items);
        setListTotal(list.total);
        setMatrix(null);
      } else if (mode === "matrix") {
        setMatrix(await fetchEventMatrix(range, tenantKey));
        setEvents([]);
        setListTotal(0);
      } else if (mode === "projects") {
        setMatrix(null);
        setEvents([]);
        setListTotal(0);
        const answered = tenantKey ? await fetchEventPlaces(range, tenantKey) : null;
        setPlaces(answered?.places ?? []);
        setPlacesTotal(answered?.placesTotal ?? 0);
        setNow(Date.now());
      } else {
        setMatrix(null);
        setEvents([]);
        setListTotal(0);
      }
      setUpdatedAt(Date.now());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Не вдалось прочитати журнал");
    } finally {
      setLoading(false);
    }
  }, [mode, range, tenantKey]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- асинхронне завантаження: setState усередині load()
    void load();
  }, [load, refreshToken]);

  useEffect(() => {
    rememberAnalyticsView({ mode, period, range, expandedUserId, tenantKey });
  }, [mode, period, range, expandedUserId, tenantKey]);

  const userRequestKey =
    expandedUserId === null
      ? null
      : JSON.stringify([
          mode,
          expandedUserId,
          range.from,
          range.to,
          tenantKey,
          refreshToken,
          userRequestToken,
        ]);

  // Дії розгорнутої людини тягнуться окремо від зведення — і перечитуються,
  // коли змінився діапазон або натиснули «Оновити»: акордеон лишається
  // відкритим, а не скидає вигляд сторінки. Індикатор завантаження виводиться
  // з ключа запиту, тому ефект не мусить синхронно міняти стан під час запуску.
  useEffect(() => {
    const requestKey = userRequestKey;
    if (expandedUserId === null || mode !== "users" || requestKey === null) return;
    let cancelled = false;
    void fetchEvents({
      ...range,
      userId: expandedUserId,
      limit: EVENT_PAGE_SIZE,
      tenant: tenantKey,
    })
      .then((list) => {
        if (cancelled) return;
        setUserEvents({ [expandedUserId]: list.items });
        setUserTotals({ [expandedUserId]: list.total });
        setSettledUserRequest(requestKey);
        setError(null);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setSettledUserRequest(requestKey);
        setError(err instanceof Error ? err.message : "Не вдалось прочитати дії людини");
      });
    return () => {
      cancelled = true;
    };
  }, [expandedUserId, mode, range, tenantKey, userRequestKey]);

  const loadingUser =
    mode === "users" && userRequestKey !== null && userRequestKey !== settledUserRequest
      ? expandedUserId
      : null;

  /** Готовий проміжок у годинах; `null` — межи задані вручну. */
  const presetHours = period === "period" ? null : presetWindowHours(period);

  const projectName = useCallback(
    (tenantId: number | null) => projectNameOf(tenantId, projects),
    [projects],
  );

  const changeTenant = useCallback((key: string | null) => {
    setTenantKey(key);
    // Людина з іншого проєкту — інша історія: старий акордеон закривається.
    setExpandedUserId(null);
  }, []);

  const applyPreset = useCallback((key: EventPresetKey) => {
    setPeriod(key);
    setRange(presetRange(presetWindowHours(key)));
    // Готовий проміжок застосовується дотиком — поверхня більше не потрібна.
    setPeriodOpen(false);
  }, []);

  const applyRange = useCallback((from: string, to: string) => {
    setPeriod("period");
    setRange(rangeFromInputs(from, to));
    setPeriodOpen(false);
  }, []);

  const reload = useCallback(() => {
    const next = refreshRange(range, presetHours);
    if (next !== range) setRange(next);
    setRefreshToken((token) => token + 1);
  }, [presetHours, range]);

  const toggleUser = useCallback((userId: number) => {
    setExpandedUserId((current) => (current === userId ? null : userId));
    setUserRequestToken((token) => token + 1);
  }, []);

  const changeMode = useCallback((nextMode: AnalyticsMode) => {
    setMode(nextMode);
    setUserRequestToken((token) => token + 1);
  }, []);

  const loadMore = useCallback(async () => {
    if (loadingMore || events.length >= listTotal) return;
    setLoadingMore(true);
    try {
      const page = await fetchEvents({
        ...range,
        limit: EVENT_PAGE_SIZE,
        offset: events.length,
      });
      setEvents((prev) => mergeEvents(prev, page.items));
      setListTotal(page.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Не вдалось догортати журнал");
    } finally {
      setLoadingMore(false);
    }
  }, [events.length, listTotal, loadingMore, range]);

  return {
    mode,
    setMode: changeMode,
    period,
    tenantKey,
    setTenant: changeTenant,
    applyPreset,
    rangeInput: { from: toDateTimeInput(range.from), to: toDateTimeInput(range.to) },
    periodText: periodLabel(period),
    periodOpen,
    openPeriod: () => setPeriodOpen(true),
    closePeriod: () => setPeriodOpen(false),
    applyRange,
    range,
    summary,
    matrix,
    projects,
    projectName,
    places,
    placesTotal,
    now,
    events,
    listTotal,
    expandedUserId,
    userEvents,
    userTotals,
    loading,
    loadingUser,
    loadingMore,
    updatedAt,
    error,
    cleanupOpen,
    openCleanup: () => setCleanupOpen(true),
    closeCleanup: () => setCleanupOpen(false),
    reload,
    toggleUser,
    loadMore,
  };
}
