/**
 * Головна спільноти як у Skool: сама спільнота, її зірки й відгуки. Дані
 * приходять із каталогу (він і так знає все публічне) і з окремого виклику
 * відгуків — другого опису спільноти не заводимо.
 *
 * @module web-platform-dev/src/pages/communities/useCommunityLanding
 */

import { useCallback, useEffect, useState } from "react";
import {
  fetchCatalog,
  fetchReviews,
  joinCommunity,
  saveReview,
  type CatalogCommunity,
  type CommunityReview,
} from "@/shared/api/communities.api";

/** Що показує екран: спільноту, її відгуки або причину, чому ні. */
export interface CommunityLandingState {
  status: "loading" | "ready" | "failed" | "missing";
  community: CatalogCommunity | null;
  average: number | null;
  count: number;
  reviews: CommunityReview[];
}

export function useCommunityLanding(key: string) {
  const [state, setState] = useState<CommunityLandingState>({
    status: "loading",
    community: null,
    average: null,
    count: 0,
    reviews: [],
  });

  const load = useCallback(async () => {
    try {
      const [catalog, reviews] = await Promise.all([fetchCatalog(), fetchReviews(key)]);
      const community = catalog.find((item) => item.key === key) ?? null;
      setState((prev) => ({
        ...prev,
        status: community ? "ready" : "missing",
        community,
        average: reviews.average,
        count: reviews.count,
        reviews: reviews.reviews,
      }));
    } catch {
      setState((prev) => ({ ...prev, status: "failed" }));
    }
  }, [key]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- стан ставиться після await, а не в тілі ефекту (як у `TenantEntryPage`)
    void load();
  }, [load]);

  const retry = useCallback(() => {
    setState((prev) => ({ ...prev, status: "loading" }));
    void load();
  }, [load]);

  /** Вступ із головної: результат — стан екрана, а не виняток. */
  const join = useCallback(async (): Promise<"member" | "requested" | "failed"> => {
    try {
      const result = await joinCommunity(key);
      if (result.status === "member") void load();
      return result.status;
    } catch {
      return "failed";
    }
  }, [key, load]);

  /** Свій відгук: після збереження перечитуємо зірки з сервера, а не рахуємо їх тут. */
  const save = useCallback(
    async (rating: number, body: string): Promise<"saved" | "failed"> => {
      try {
        await saveReview(key, rating, body);
        await load();
        return "saved";
      } catch {
        return "failed";
      }
    },
    [key, load],
  );

  return { ...state, retry, join, save };
}
