/**
 * Стан каталогу спільнот: список, вступ одним дотиком і відмова ліміту.
 *
 * `429` — це стан екрана, а не збій: людина бачить, чия стеля вичерпана, а не
 * «щось пішло не так».
 *
 * @module web-platform-dev/src/pages/communities/useCommunities
 */

import { useCallback, useEffect, useState } from "react";
import {
  JoinRateLimitedError,
  fetchCatalog,
  joinCommunity,
  type CatalogCommunity,
} from "@/shared/api/communities.api";

/** Що сказати після вступу: людина вже в спільноті або прохання пішло. */
export interface JoinNotice {
  tone: "done" | "waiting" | "limited" | "failed";
  text: string;
}

export interface CommunitiesState {
  status: "loading" | "ready" | "failed";
  communities: CatalogCommunity[];
  /** Ключ спільноти, у яку зараз вступаємо. */
  busyKey: string | null;
  notice: JoinNotice | null;
}

export function useCommunities(labels: {
  failed: string;
  joined: string;
  requested: string;
  joinFailed: string;
  limitUser: string;
  limitCommunity: string;
}) {
  const [state, setState] = useState<CommunitiesState>({
    status: "loading",
    communities: [],
    busyKey: null,
    notice: null,
  });

  const load = useCallback(async () => {
    try {
      const communities = await fetchCatalog();
      setState((prev) => ({ ...prev, status: "ready", communities }));
    } catch {
      setState((prev) => ({ ...prev, status: "failed" }));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const retry = useCallback(() => {
    setState((prev) => ({ ...prev, status: "loading", notice: null }));
    void load();
  }, [load]);

  const join = useCallback(
    async (community: CatalogCommunity) => {
      setState((prev) => ({ ...prev, busyKey: community.key, notice: null }));
      try {
        const result = await joinCommunity(community.key);
        setState((prev) => ({
          ...prev,
          busyKey: null,
          notice:
            result.status === "member"
              ? { tone: "done", text: labels.joined.replace("{name}", community.name) }
              : { tone: "waiting", text: labels.requested.replace("{name}", community.name) },
          communities: prev.communities.map((item) =>
            item.key === community.key ? { ...item, member: result.status === "member" } : item,
          ),
        }));
      } catch (error: unknown) {
        if (error instanceof JoinRateLimitedError) {
          setState((prev) => ({
            ...prev,
            busyKey: null,
            notice: {
              tone: "limited",
              text: error.scope === "community" ? labels.limitCommunity : labels.limitUser,
            },
          }));
          return;
        }
        setState((prev) => ({
          ...prev,
          busyKey: null,
          notice: { tone: "failed", text: labels.joinFailed },
        }));
      }
    },
    [labels.joinFailed, labels.joined, labels.limitCommunity, labels.limitUser, labels.requested],
  );

  return { ...state, join, retry };
}
