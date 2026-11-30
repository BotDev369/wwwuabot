/**
 * «Проєкти» — список і режим входу кожного: за проханням чи відкритий.
 *
 * Режим належить проєкту (D41), тож відкритий вступ одного не послаблює замок
 * інших, а продукт лишається за запрошеннями.
 *
 * @module web-admin-dev/src/pages/projects/ProjectsPage
 */

import { useEffect, useState } from "react";
import { SwitchRow } from "@wwwuabot/shared";
import { PageTopbar } from "../../layout/PageTopbar";
import {
  listAdminTenants,
  updateTenantJoinMode,
  type AdminTenant,
} from "../../shared/api/tenants.api";
import { contentErrorMessage } from "../tenant/content-errors";
import labels from "./projects-labels.json";

type Status = "loading" | "idle" | "error";

/** Другий рядок рядка: скільки членів і який режим діє зараз. */
function hintOf(tenant: AdminTenant): string {
  const members = labels.members.replace("{n}", String(tenant.members ?? 0));
  const mode = tenant.status === "active" ? modeWord(tenant) : labels.archived;
  return `${members} · ${mode}`;
}

function modeWord(tenant: AdminTenant): string {
  return tenant.join_mode === "open" ? labels.open : labels.request;
}

export function ProjectsPage() {
  const [tenants, setTenants] = useState<AdminTenant[]>([]);
  const [status, setStatus] = useState<Status>("loading");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState<number | null>(null);

  useEffect(() => {
    let alive = true;
    listAdminTenants()
      .then((list) => {
        if (!alive) return;
        setTenants(list);
        setStatus("idle");
      })
      .catch((e: unknown) => {
        if (!alive) return;
        setError(contentErrorMessage(e));
        setStatus("error");
      });
    return () => {
      alive = false;
    };
  }, []);

  async function reload(): Promise<void> {
    setError("");
    try {
      setTenants(await listAdminTenants());
      setStatus("idle");
    } catch (e: unknown) {
      setError(contentErrorMessage(e));
      setStatus("error");
    }
  }

  async function toggle(tenant: AdminTenant, open: boolean): Promise<void> {
    setSaving(tenant.id);
    setError("");
    try {
      const updated = await updateTenantJoinMode(tenant.id, open ? "open" : "request");
      setTenants((list) => list.map((item) => (item.id === tenant.id ? updated : item)));
    } catch (e: unknown) {
      setError(contentErrorMessage(e) || labels.saveFailed);
    } finally {
      setSaving(null);
    }
  }

  return (
    <>
      <PageTopbar>
        <h1 className="wb-topbar-title">{labels.title}</h1>
      </PageTopbar>

      <div className="wb-page-body">
        <p className="wb-text-sm wb-text-muted">{labels.hint}</p>
        {status === "loading" ? (
          <p className="empty-state-text">{labels.loading}</p>
        ) : status === "error" && tenants.length === 0 ? (
          <div className="empty-state">
            <p className="empty-state-text">
              {labels.loadFailed}: {error}
            </p>
            <button
              className="wb-btn wb-btn-secondary"
              onClick={() => {
                setStatus("loading");
                void reload();
              }}
            >
              {labels.retry}
            </button>
          </div>
        ) : tenants.length === 0 ? (
          <p className="empty-state-text">{labels.empty}</p>
        ) : (
          <div className="wb-switch-group">
            {tenants.map((tenant) => (
              <SwitchRow
                key={tenant.id}
                label={`${tenant.name || tenant.key} · ${tenant.key}`}
                hint={hintOf(tenant)}
                checked={tenant.join_mode === "open"}
                disabled={tenant.status !== "active" || saving === tenant.id}
                onToggle={(next) => void toggle(tenant, next)}
              />
            ))}
          </div>
        )}
        {error && tenants.length > 0 && <p className="wb-admin-error">{error}</p>}
      </div>
    </>
  );
}
