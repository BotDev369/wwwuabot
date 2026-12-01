/**
 * Стан екрана «Проєкт»: хто я тут і які тарифи в учасників.
 *
 * Дозвіл каже сервер (`owner` і `403`), а не клієнт: `403` — стан, не збій.
 * @module web-platform-dev/src/pages/project/useTenantProject
 */

import { useCallback, useEffect, useState } from "react";
import { fetchTenantEntry, type TenantEntry } from "@/shared/api/tenant-entry.api";
import {
  fetchTenantMembers,
  removeTenantMember,
  setMemberTariff,
  transferTenantOwnership,
  TenantMembershipError,
  TenantOwnerRequiredError,
  type TenantMember,
  type TenantTariff,
} from "@/shared/api/tenant-project.api";

export type ProjectStatus = "loading" | "ready" | "missing" | "failed";

export interface TenantProjectState {
  status: ProjectStatus;
  entry: TenantEntry | null;
  members: TenantMember[];
  /** Номер учасника, чий тариф зараз зберігається. */
  busyUserId: number | null;
  /** Сервер відмовив у праві — очікуваний стан, не збій. */
  forbidden: boolean;
  /** Людське пояснення збою; `null` — усе гаразд. */
  error: string | null;
}

export function useTenantProject(labels: {
  failed: string;
  forbidden: string;
  removeFailed: string;
  transferFailed: string;
}) {
  const [state, setState] = useState<TenantProjectState>({
    status: "loading",
    entry: null,
    members: [],
    busyUserId: null,
    forbidden: false,
    error: null,
  });

  const load = useCallback(async () => {
    try {
      const entry = await fetchTenantEntry();
      if (!entry) {
        setState((prev) => ({ ...prev, status: "missing", entry: null }));
        return;
      }
      // Список питаємо лише власника: для інших сервер однаково відповість 403.
      const members = entry.owner ? await fetchTenantMembers() : [];
      setState({
        status: "ready",
        entry,
        members,
        busyUserId: null,
        forbidden: false,
        error: null,
      });
    } catch (error: unknown) {
      if (error instanceof TenantOwnerRequiredError) {
        setState((prev) => ({ ...prev, status: "ready", forbidden: true }));
        return;
      }
      setState((prev) => ({ ...prev, status: "failed", error: labels.failed }));
    }
  }, [labels.failed]);

  useEffect(() => {
    void load();
  }, [load]);

  const retry = useCallback(() => {
    setState((prev) => ({ ...prev, status: "loading", error: null, forbidden: false }));
    void load();
  }, [load]);

  const changeTariff = useCallback(
    async (userId: number, tariff: TenantTariff) => {
      setState((prev) => ({ ...prev, busyUserId: userId, error: null }));
      try {
        const updated = await setMemberTariff(userId, tariff);
        setState((prev) => ({
          ...prev,
          busyUserId: null,
          forbidden: false,
          members: prev.members.map((member) =>
            member.user_id === updated.user_id ? { ...member, tariff: updated.tariff } : member,
          ),
        }));
      } catch (error: unknown) {
        if (error instanceof TenantOwnerRequiredError) {
          setState((prev) => ({ ...prev, busyUserId: null, forbidden: true }));
          return;
        }
        setState((prev) => ({ ...prev, busyUserId: null, error: labels.failed }));
      }
    },
    [labels.failed],
  );

  const removeMember = useCallback(
    async (userId: number) => {
      setState((prev) => ({ ...prev, busyUserId: userId, error: null }));
      try {
        await removeTenantMember(userId);
        setState((prev) => ({
          ...prev,
          busyUserId: null,
          members: prev.members.filter((member) => member.user_id !== userId),
        }));
      } catch (error: unknown) {
        setState((prev) => ({
          ...prev,
          busyUserId: null,
          forbidden: error instanceof TenantOwnerRequiredError,
          error: error instanceof TenantMembershipError ? labels.removeFailed : labels.failed,
        }));
      }
    },
    [labels.failed, labels.removeFailed],
  );

  const transferOwner = useCallback(
    async (userId: number) => {
      setState((prev) => ({ ...prev, busyUserId: userId, error: null }));
      try {
        await transferTenantOwnership(userId);
        // Ролі змінились у обох: перечитуємо проєкт, а не правимо список на око.
        await load();
      } catch (error: unknown) {
        setState((prev) => ({
          ...prev,
          busyUserId: null,
          forbidden: error instanceof TenantOwnerRequiredError,
          error: error instanceof TenantMembershipError ? labels.transferFailed : labels.failed,
        }));
      }
    },
    [labels.failed, labels.transferFailed, load],
  );

  return { ...state, retry, changeTariff, removeMember, transferOwner };
}
