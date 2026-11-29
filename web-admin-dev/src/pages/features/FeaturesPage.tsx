/**
 * «Фічі» — розділи платформи, які бачить вибраний проєкт.
 *
 * Один перемикач = один розділ; підсторінки успадковують його. Читає й пише
 * той самий реєстр, що й гейти на трьох поверхнях (`docs/FEATURES.md`).
 * @module web-admin-dev/src/pages/features/FeaturesPage
 */

import { useCallback, useEffect, useState } from "react";
import { SwitchRow } from "@wwwuabot/shared";
import { PageTopbar } from "../../layout/PageTopbar";
import {
  listTenantFeatures,
  updateTenantFeature,
  type FeatureState,
} from "../../shared/api/features.api";
import { ProjectSelect } from "../tenant/ProjectSelect";
import { contentErrorMessage } from "../tenant/content-errors";
import { useSelectedTenant } from "../tenant/selected-tenant.store";
import labels from "./features-labels.json";

type Status = "loading" | "idle" | "error";

export function FeaturesPage() {
  const tenantKey = useSelectedTenant((state) => state.key);
  const [features, setFeatures] = useState<FeatureState[]>([]);
  const [status, setStatus] = useState<Status>("loading");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setFeatures(await listTenantFeatures(tenantKey));
      setStatus("idle");
    } catch (e) {
      setError(contentErrorMessage(e));
      setStatus("error");
    }
  }, [tenantKey]);

  useEffect(() => {
    // Інший проєкт — інші перемикачі: старі не мають блимнути під новою назвою.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- асинхронне завантаження: setState усередині load()
    setFeatures([]);
    setStatus("loading");
    void load();
  }, [load]);

  async function toggle(feature: string, enabled: boolean): Promise<void> {
    setSaving(feature);
    setError("");
    try {
      await updateTenantFeature(tenantKey, feature, enabled);
      setFeatures((list) =>
        list.map((item) => (item.key === feature ? { ...item, enabled } : item)),
      );
    } catch (e) {
      setError(contentErrorMessage(e) || labels.saveFailed);
    } finally {
      setSaving(null);
    }
  }

  return (
    <>
      <PageTopbar>
        <h1 className="wb-topbar-title">{labels.title}</h1>
        <div className="wb-topbar-right">
          <ProjectSelect />
        </div>
      </PageTopbar>

      <div className="wb-page-body">
        <p className="wb-text-sm wb-text-muted">{labels.hint}</p>
        {status === "loading" ? (
          <p className="empty-state-text">{labels.loading}</p>
        ) : status === "error" && features.length === 0 ? (
          <div className="empty-state">
            <p className="empty-state-text">
              {labels.loadFailed}: {error}
            </p>
            <button
              className="wb-btn wb-btn-secondary"
              onClick={() => {
                setStatus("loading");
                void load();
              }}
            >
              {labels.retry}
            </button>
          </div>
        ) : (
          <div className="wb-switch-group">
            {features.map((feature) => (
              <SwitchRow
                key={feature.key}
                label={feature.title}
                checked={feature.enabled}
                disabled={saving === feature.key}
                onToggle={(next) => void toggle(feature.key, next)}
              />
            ))}
          </div>
        )}
        {error && features.length > 0 && <p className="wb-admin-error">{error}</p>}
      </div>
    </>
  );
}
