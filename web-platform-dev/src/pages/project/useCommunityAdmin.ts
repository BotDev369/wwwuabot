/**
 * Стан керування спільнотою на `/project`: оголошення й перелік фіч. Чернетка
 * тексту живе тут до явного збереження, а `403` показується як стан, а не збій.
 *
 * @module web-platform-dev/src/pages/project/useCommunityAdmin
 */

import { useCallback, useEffect, useState } from "react";
import {
  fetchCommunityHome,
  fetchOwnerFeatures,
  saveCommunityAnnouncement,
  setOwnerFeature,
  type OwnerFeature,
} from "@/shared/api/community.api";
import { TenantOwnerRequiredError } from "@/shared/api/tenant-project.api";

/** Стан панелі: що вже завантажено, що зберігається й чим усе скінчилось. */
export interface CommunityAdminState {
  title: string;
  body: string;
  features: OwnerFeature[];
  /** Стеля полів — від шаблону, а не друга цифра у формі. */
  limits: { title: number; body: number };
  loading: boolean;
  /** Фіча, чий перемикач зараз зберігається. */
  busyFeature: string | null;
  saving: boolean;
  /** Оголошення збережено — підтвердження, яке не бреше наступного кадру. */
  saved: boolean;
  forbidden: boolean;
  error: string | null;
}

export function useCommunityAdmin(labels: { failed: string; saved: string }) {
  const [state, setState] = useState<CommunityAdminState>({
    title: "",
    body: "",
    limits: { title: 90, body: 4000 },
    features: [],
    loading: true,
    busyFeature: null,
    saving: false,
    saved: false,
    forbidden: false,
    error: null,
  });

  const load = useCallback(async () => {
    try {
      const [features, home] = await Promise.all([fetchOwnerFeatures(), fetchCommunityHome()]);
      setState((prev) => ({
        ...prev,
        features,
        limits: home.limits,
        // Чернетка стартує з написаного: власник править своє оголошення, а не
        // пише його щоразу заново.
        title: prev.title || home.announcement?.title || "",
        body: prev.body || home.announcement?.body || "",
        loading: false,
        forbidden: false,
      }));
    } catch (error: unknown) {
      setState((prev) => ({
        ...prev,
        loading: false,
        forbidden: error instanceof TenantOwnerRequiredError,
        error: error instanceof TenantOwnerRequiredError ? null : labels.failed,
      }));
    }
  }, [labels.failed]);

  useEffect(() => {
    void load();
  }, [load]);

  const setTitle = useCallback((title: string) => {
    setState((prev) => ({ ...prev, title, saved: false, error: null }));
  }, []);

  const setBody = useCallback((body: string) => {
    setState((prev) => ({ ...prev, body, saved: false, error: null }));
  }, []);

  const save = useCallback(async () => {
    setState((prev) => ({ ...prev, saving: true, error: null, saved: false }));
    try {
      const announcement = await saveCommunityAnnouncement(state.title, state.body);
      setState((prev) => ({
        ...prev,
        saving: false,
        saved: true,
        title: announcement.title,
        body: announcement.body,
      }));
    } catch (error: unknown) {
      setState((prev) => ({
        ...prev,
        saving: false,
        forbidden: error instanceof TenantOwnerRequiredError,
        error: error instanceof TenantOwnerRequiredError ? null : labels.failed,
      }));
    }
  }, [labels.failed, state.body, state.title]);

  const toggleFeature = useCallback(
    async (feature: string, enabled: boolean) => {
      setState((prev) => ({ ...prev, busyFeature: feature, error: null }));
      try {
        await setOwnerFeature(feature, enabled);
        setState((prev) => ({
          ...prev,
          busyFeature: null,
          features: prev.features.map((item) =>
            item.key === feature ? { ...item, enabled } : item,
          ),
        }));
      } catch (error: unknown) {
        setState((prev) => ({
          ...prev,
          busyFeature: null,
          forbidden: error instanceof TenantOwnerRequiredError,
          error: error instanceof TenantOwnerRequiredError ? null : labels.failed,
        }));
      }
    },
    [labels.failed],
  );

  return { ...state, setTitle, setBody, save, toggleFeature, retry: load };
}
