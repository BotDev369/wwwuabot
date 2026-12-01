/**
 * «Проєкт» в акаунті: вихід із проєкту, у якому людина член.
 *
 * Головний проєкт і власник мовчать: вихід там неможливий, і це каже сервер.
 * @module web-platform-dev/src/pages/AccountProjectSection
 */

import { useEffect, useState, type ReactElement } from "react";
import { useDialog } from "@wwwuabot/ui/dialog";
import { useScreens } from "@/layout/useScreens";
import { fetchTenantEntry, type TenantEntry } from "@/shared/api/tenant-entry.api";
import { leaveTenant } from "@/shared/api/tenant-project.api";
import labels from "./project/project-labels.json";

export function AccountProjectSection(): ReactElement | null {
  const dialog = useDialog();
  const screens = useScreens();
  const [entry, setEntry] = useState<TenantEntry | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetchTenantEntry()
      .then((result) => {
        if (!cancelled) setEntry(result);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Головний проєкт і не-член: показувати нічого — це не «порожній» екран.
  if (!entry || entry.tenant.key === "main" || !entry.member) return null;

  if (done) {
    return (
      <div className="wb-empty">
        <p className="wb-text-muted">{labels.leaveDone}</p>
      </div>
    );
  }

  const name = entry.tenant.name || entry.tenant.key;

  async function onLeave(): Promise<void> {
    const ok = await dialog.confirm(labels.leaveConfirm.replace("{name}", name), {
      tone: "danger",
      confirmText: labels.leaveAction,
    });
    if (!ok) return;

    setBusy(true);
    setFailed(false);
    try {
      await leaveTenant();
      setDone(true);
      // Каркас перечитує екрани: сервер тепер відповідає `403`, і гейт
      // показує вхід у проєкт, а не меню, якого в людини вже немає.
      screens.reload?.();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="wb-empty">
      <p className="wb-text-muted">{labels.leaveText.replace("{name}", name)}</p>
      {entry.owner ? (
        <p className="wb-text-muted">{labels.leaveOwner}</p>
      ) : (
        <button
          type="button"
          className="wb-btn wb-btn-secondary"
          disabled={busy}
          onClick={() => void onLeave()}
        >
          {labels.leaveAction}
        </button>
      )}
      {failed && <p className="wb-text-red">{labels.leaveFailed}</p>}
    </div>
  );
}
