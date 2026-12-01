/**
 * Стан каталогу: список, вступ, запрошення друга й вихід. `429` і відмова
 * виходу — стани екрана, а не збої: людина бачить причину словами (чия стеля
 * вичерпана, чи вона власник), а не «щось пішло не так».
 *
 * @module web-platform-dev/src/pages/communities/useCommunities
 */

import { useCallback, useEffect, useState } from "react";
import {
  CannotLeaveError,
  JoinRateLimitedError,
  createInvite,
  fetchCatalog,
  joinCommunity,
  leaveCommunity,
  type CatalogCommunity,
} from "@/shared/api/communities.api";

/** Що сказати після дії: вступив, попросив, запросив, вийшов або чому ні. */
export interface CatalogNotice {
  tone: "done" | "waiting" | "limited" | "failed";
  text: string;
}

/** Свіжий лінк-запрошення в одну спільноту. */
export interface InviteState {
  key: string;
  deepLink: string;
}

export interface CommunitiesState {
  status: "loading" | "ready" | "failed";
  communities: CatalogCommunity[];
  /** Ключ спільноти, у якій зараз діємо (вступ, вихід, запрошення). */
  busyKey: string | null;
  notice: CatalogNotice | null;
  invite: InviteState | null;
}

export interface CommunitiesLabels {
  failed: string;
  joined: string;
  requested: string;
  joinFailed: string;
  limitUser: string;
  limitCommunity: string;
  inviteFailed: string;
  leaveDone: string;
  leaveFailed: string;
  leaveOwner: string;
}

export function useCommunities(labels: CommunitiesLabels) {
  const [state, setState] = useState<CommunitiesState>({
    status: "loading",
    communities: [],
    busyKey: null,
    notice: null,
    invite: null,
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

  /** Спільний початок дії: один `busyKey` і жодного старого повідомлення. */
  const begin = useCallback((key: string) => {
    setState((prev) => ({ ...prev, busyKey: key, notice: null, invite: null }));
  }, []);

  /**
   * Вступ. Повертає, чим закінчилось: вітрина без кнопок відкриває спільноту
   * лише тоді, коли людина справді стала членом, а не подала прохання.
   */
  const join = useCallback(
    async (community: CatalogCommunity): Promise<"member" | "requested" | null> => {
      begin(community.key);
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
        return result.status;
      } catch (error: unknown) {
        setState((prev) => ({ ...prev, busyKey: null, notice: limitOrFail(error, labels) }));
        return null;
      }
    },
    [begin, labels],
  );

  const requestInvite = useCallback(
    async (community: CatalogCommunity) => {
      begin(community.key);
      try {
        const result = await createInvite(community.key);
        setState((prev) => ({
          ...prev,
          busyKey: null,
          invite: { key: result.key, deepLink: result.deepLink },
          communities: prev.communities.map((item) =>
            item.key === community.key ? { ...item, invited: result.invited } : item,
          ),
        }));
      } catch {
        setState((prev) => ({
          ...prev,
          busyKey: null,
          notice: { tone: "failed", text: labels.inviteFailed },
        }));
      }
    },
    [begin, labels.inviteFailed],
  );

  const leave = useCallback(
    async (community: CatalogCommunity) => {
      begin(community.key);
      try {
        await leaveCommunity(community.key);
        setState((prev) => ({
          ...prev,
          busyKey: null,
          notice: { tone: "done", text: labels.leaveDone.replace("{name}", community.name) },
          communities: prev.communities.map((item) =>
            item.key === community.key
              ? { ...item, member: false, invited: 0, members: Math.max(0, item.members - 1) }
              : item,
          ),
        }));
      } catch (error: unknown) {
        const owner = error instanceof CannotLeaveError && error.reason === "owner_cannot_leave";
        setState((prev) => ({
          ...prev,
          busyKey: null,
          notice: { tone: "failed", text: owner ? labels.leaveOwner : labels.leaveFailed },
        }));
      }
    },
    [begin, labels.leaveDone, labels.leaveFailed, labels.leaveOwner],
  );

  return { ...state, join, requestInvite, leave, retry };
}

/** Ліміт — окреме пояснення, решта — одна чесна відмова. */
function limitOrFail(error: unknown, labels: CommunitiesLabels): CatalogNotice {
  if (error instanceof JoinRateLimitedError) {
    return {
      tone: "limited",
      text: error.scope === "community" ? labels.limitCommunity : labels.limitUser,
    };
  }
  return { tone: "failed", text: labels.joinFailed };
}
