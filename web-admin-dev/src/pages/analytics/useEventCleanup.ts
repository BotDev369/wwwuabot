/**
 * Стан прибирання: спершу `dryRun` (скільки підпадає), потім підтвердження
 * спільним діалогом — видалення незворотне, тож число видно до нього.
 *
 * @module web-admin-dev/src/pages/analytics/useEventCleanup
 */

import { useCallback, useState } from "react";
import { useDialog } from "@wwwuabot/ui/dialog";
import type { EventProjectSummary, EventUserSummary } from "@wwwuabot/shared/events";
import { cleanupEvents } from "../../shared/api/events.api";
import { rangeFromInputs } from "./analytics-view";
import { useLogUsers } from "./useLogUsers";
import {
  buildCleanupRequest,
  cleanupTargetLabel,
  initialCleanupForm,
  type CleanupForm,
} from "./cleanup-view";

export interface CleanupState {
  form: CleanupForm;
  update: (patch: Partial<CleanupForm>) => void;
  run: () => Promise<void>;
  busy: boolean;
  error: string | null;
  /** Люди з журналу — вибір замість ручного вводу номера. */
  users: EventUserSummary[];
  usersLoading: boolean;
  usersError: string | null;
  userSearch: string;
  setUserSearch: (value: string) => void;
}

/**
 * Прибирання діє на вибраний проєкт екрана: фільтр, що звужує вигляд і не
 * звужує видалення, виглядав би як звуження, якого немає.
 */
export function useEventCleanup({
  range,
  tenantKey,
  projects,
  onDeleted,
}: {
  range: { from: string; to: string };
  tenantKey: string | null;
  projects: readonly EventProjectSummary[];
  onDeleted: () => void;
}): CleanupState {
  const dialog = useDialog();
  const [form, setForm] = useState<CleanupForm>(() => initialCleanupForm(range, tenantKey));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [userSearch, setUserSearch] = useState("");
  // Люди — з того самого проєкту й періоду, у яких прибираємо: інакше число
  // біля людини обіцяло б більше, ніж видалиться.
  const periodRange =
    form.period === "range" && (form.fromInput || form.toInput)
      ? rangeFromInputs(form.fromInput, form.toInput)
      : null;
  const logUsers = useLogUsers(userSearch, form.tenantKey, periodRange?.from, periodRange?.to);

  const update = useCallback((patch: Partial<CleanupForm>) => {
    setForm((current) => ({
      ...current,
      ...patch,
      // Список людей — з вибраного проєкту: чужа людина лишалась би вибраною
      // невидимою і дала б нуль там, де події є.
      ...(patch.tenantKey !== undefined ? { userId: "" } : {}),
    }));
    setError(null);
  }, []);

  const run = useCallback(async () => {
    const built = buildCleanupRequest(form);
    if ("error" in built) {
      setError(built.error);
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const preview = await cleanupEvents({ ...built.request, dryRun: true });
      const matched = preview.matched ?? 0;
      if (matched === 0) {
        await dialog.alert("Під ці ознаки не підпадає жодна подія", { title: "Нічого чистити" });
        return;
      }

      const projectName = form.tenantKey
        ? (projects.find((project) => project.key === form.tenantKey)?.name ?? null)
        : null;
      const confirmed = await dialog.confirm(
        `Видалити ${matched} подій? ${cleanupTargetLabel(built.request, projectName)}. Відновити їх буде неможливо.`,
        { title: "Очистити журнал", tone: "danger", confirmText: "Видалити" },
      );
      if (!confirmed) return;

      const done = await cleanupEvents(built.request);
      await dialog.alert(`Видалено ${done.deleted ?? 0} подій`, { title: "Журнал очищено" });
      onDeleted();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Не вдалось прибрати журнал");
    } finally {
      setBusy(false);
    }
  }, [dialog, form, onDeleted, projects]);

  return {
    form,
    update,
    run,
    busy,
    error,
    users: logUsers.users,
    usersLoading: logUsers.loading,
    usersError: logUsers.error,
    userSearch,
    setUserSearch,
  };
}
