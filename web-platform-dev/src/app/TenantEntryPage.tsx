/**
 * Вхід у проєкт — замість порожнього каркаса (`docs/ENTRY_MODES.md`).
 *
 * Слова — у `tenant-entry-labels.json`: дерево екранів, звідки їх беруть інші
 * поверхні, саме й закрите. Каркас — спільний `.wb-auth*`, як у сторінки відмови.
 *
 * @module web-platform-dev/src/app/TenantEntryPage
 */

import { useCallback, useEffect, useState, type ReactElement } from "react";
import { useNavigate } from "react-router-dom";
import { fetchTenantEntry, joinTenant, type TenantEntry } from "@/shared/api/tenant-entry.api";
import labels from "./tenant-entry-labels.json";

type Status = "loading" | "ready" | "missing" | "failed";

interface TenantEntryPageProps {
  /** Людина стала членом проєкту — каркас може перечитати дерево. */
  onJoined: () => void;
}

export function TenantEntryPage({ onJoined }: TenantEntryPageProps): ReactElement {
  const navigate = useNavigate();
  const [status, setStatus] = useState<Status>("loading");
  const [entry, setEntry] = useState<TenantEntry | null>(null);
  const [busy, setBusy] = useState(false);
  const [requested, setRequested] = useState(false);
  const [joinFailed, setJoinFailed] = useState(false);

  // Стан «завантажується» ставить той, хто починає: ефект — на першому кадрі
  // (він і так `loading`), кнопка «Спробувати ще» — своїм дотиком.
  const load = useCallback(async () => {
    try {
      const result = await fetchTenantEntry();
      setEntry(result);
      setStatus(result ? "ready" : "missing");
    } catch {
      setStatus("failed");
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- стан ставиться після await, а не в тілі ефекту (як у `FeaturesPage`)
    void load();
  }, [load]);

  async function onJoin(): Promise<void> {
    if (busy) return;
    setBusy(true);
    setJoinFailed(false);
    try {
      const outcome = await joinTenant();
      if (outcome === "member") onJoined();
      else setRequested(true);
    } catch {
      setJoinFailed(true);
    } finally {
      setBusy(false);
    }
  }

  if (status === "loading") return <div className="wb-auth" />;

  return (
    <div className="wb-auth wb-auth--page">
      <div className="wb-auth-sheet">
        <form className="wb-auth-contact" onSubmit={(event) => event.preventDefault()}>
          <h2 className="wb-auth-contact-title">{entry?.tenant.name ?? labels.heading}</h2>

          {status === "missing" ? (
            <p className="wb-auth-message">{labels.missing}</p>
          ) : status === "failed" || !entry ? (
            <>
              <p className="wb-auth-error">{labels.failed}</p>
              <button
                type="button"
                className="wb-btn wb-btn-secondary"
                onClick={() => {
                  setStatus("loading");
                  void load();
                }}
              >
                {labels.retry}
              </button>
            </>
          ) : requested ? (
            <>
              <p className="wb-auth-message">{labels.requested}</p>
              <p className="wb-auth-message">{labels.requestedHint}</p>
            </>
          ) : (
            <>
              <p className="wb-auth-message">
                {entry.mode === "open" ? labels.openLead : labels.requestLead}
              </p>
              {joinFailed ? <p className="wb-auth-error">{labels.failed}</p> : null}
              <button
                type="button"
                className="wb-btn wb-btn-primary wb-auth-submit"
                disabled={busy}
                onClick={() => void onJoin()}
              >
                {busy
                  ? labels.busy
                  : entry.mode === "open"
                    ? labels.openAction
                    : labels.requestAction}
              </button>
            </>
          )}
          {/* Глухий кут — це коли з цього екрана немає жодного шляху. Каталог є
              завжди: там видно інші спільноти людини й можна відкрити ту, де
              вона вже член. */}
          <button
            type="button"
            className="wb-btn wb-btn-secondary"
            onClick={() => navigate("/communities")}
          >
            {labels.otherCommunities}
          </button>
        </form>
      </div>
    </div>
  );
}
