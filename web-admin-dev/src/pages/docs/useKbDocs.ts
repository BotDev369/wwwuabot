/**
 * Стан сторінки «Знання»: фільтри-мітки головні, пошук другорядний.
 *
 * Фільтри живуть тут, а не в компоненті: список перечитується з бази на кожну
 * зміну. Запис відкривається окремим читанням, щоб список лишався легким.
 * @module web-admin-dev/src/pages/docs/useKbDocs
 */

import { useCallback, useEffect, useState } from "react";
import {
  createKnowledge,
  deleteKnowledge,
  listKnowledge,
  readKnowledge,
  readKnowledgeFacets,
  saveKnowledge,
  type KnowledgeFacets,
  type KnowledgeFilter,
  type KnowledgeFull,
  type KnowledgeInput,
  type KnowledgeKind,
  type KnowledgeRecord,
} from "../../shared/api/kb.api";

export type KbStatus = "loading" | "idle" | "error";

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function useKbDocs() {
  const [facets, setFacets] = useState<KnowledgeFacets | null>(null);
  const [filters, setFilters] = useState<readonly KnowledgeFilter[]>([]);
  const [kind, setKind] = useState<KnowledgeKind | null>(null);
  const [focus, setFocus] = useState<0 | 1 | null>(null);
  const [query, setQuery] = useState("");

  const [records, setRecords] = useState<readonly KnowledgeRecord[]>([]);
  const [total, setTotal] = useState(0);
  const [status, setStatus] = useState<KbStatus>("loading");
  const [error, setError] = useState("");

  const [openId, setOpenId] = useState<string | null>(null);
  const [record, setRecord] = useState<KnowledgeFull | null>(null);
  const [recordStatus, setRecordStatus] = useState<KbStatus>("idle");
  const [recordError, setRecordError] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");

  /** Лічильник перезавантажень: після запису й видалення список і чіпи свіжі. */
  const [refreshKey, setRefreshKey] = useState(0);

  const loadList = useCallback(async () => {
    setStatus("loading");
    try {
      const res = await listKnowledge({ filters, kind, focus, q: query.trim(), limit: 25 });
      setRecords(res.records);
      setTotal(res.total);
      setError("");
      setStatus("idle");
    } catch (e) {
      setError(messageOf(e));
      setStatus("error");
    }
  }, [filters, kind, focus, query]);

  const refresh = useCallback(() => {
    setRefreshKey((key) => key + 1);
    void loadList();
  }, [loadList]);

  // Чіпи без лічб — не привід ховати список: фільтри працюють і так.
  useEffect(() => {
    let alive = true;
    readKnowledgeFacets()
      .then((value) => {
        if (alive) setFacets(value);
      })
      .catch(() => {
        if (alive) setFacets(null);
      });
    return () => {
      alive = false;
    };
  }, [refreshKey]);

  useEffect(() => {
    const timer = setTimeout(() => void loadList(), 200);
    return () => clearTimeout(timer);
  }, [loadList]);

  /**
   * Один фільтр на поле: вибір другого значення замінює перше.
   *
   * Порожнє значення — це «Усі» у виборі: воно знімає фільтр із поля. Так
   * форма фільтрів уміє і поставити, і прибрати вибір одним контролом.
   */
  const toggleFilter = useCallback((field: string, value: string) => {
    setFilters((current) => {
      const same = current.find((item) => item.field === field);
      if (!value || same?.value === value) return current.filter((item) => item.field !== field);
      return [...current.filter((item) => item.field !== field), { field, value }];
    });
  }, []);

  const clearFilters = useCallback(() => {
    setFilters([]);
    setKind(null);
    setFocus(null);
    setQuery("");
  }, []);

  const open = useCallback(async (id: string) => {
    setOpenId(id);
    setRecordStatus("loading");
    setSaveError("");
    try {
      setRecord(await readKnowledge(id));
      setRecordError("");
      setRecordStatus("idle");
    } catch (e) {
      setRecord(null);
      setRecordError(messageOf(e));
      setRecordStatus("error");
    }
  }, []);

  const close = useCallback(() => {
    setOpenId(null);
    setRecord(null);
    setRecordStatus("idle");
    setSaveError("");
  }, []);

  const save = useCallback(
    async (input: KnowledgeInput): Promise<boolean> => {
      if (!openId) return false;
      setSaving(true);
      setSaveError("");
      try {
        setRecord(await saveKnowledge(openId, input));
        refresh();
        return true;
      } catch (e) {
        setSaveError(messageOf(e));
        return false;
      } finally {
        setSaving(false);
      }
    },
    [openId, refresh],
  );

  const create = useCallback(
    async (input: KnowledgeInput): Promise<boolean> => {
      setSaving(true);
      setSaveError("");
      try {
        const created = await createKnowledge(input);
        refresh();
        await open(created.id);
        return true;
      } catch (e) {
        setSaveError(messageOf(e));
        return false;
      } finally {
        setSaving(false);
      }
    },
    [refresh, open],
  );

  const remove = useCallback(async (): Promise<boolean> => {
    if (!openId) return false;
    setSaving(true);
    setSaveError("");
    try {
      await deleteKnowledge(openId);
      close();
      refresh();
      return true;
    } catch (e) {
      setSaveError(messageOf(e));
      return false;
    } finally {
      setSaving(false);
    }
  }, [openId, close, refresh]);

  const loadMore = useCallback(async () => {
    const res = await listKnowledge({
      filters,
      kind,
      focus,
      q: query.trim(),
      limit: 25,
      offset: records.length,
    });
    setRecords((current) => [...current, ...res.records]);
    setTotal(res.total);
  }, [filters, kind, focus, query, records.length]);

  const activeCount =
    filters.length + (kind ? 1 : 0) + (focus !== null ? 1 : 0) + (query.trim() ? 1 : 0);

  return {
    facets,
    filters,
    kind,
    focus,
    query,
    setQuery,
    setKind,
    setFocus,
    toggleFilter,
    clearFilters,
    activeCount,
    records,
    total,
    status,
    error,
    reload: loadList,
    openId,
    open,
    close,
    record,
    recordStatus,
    recordError,
    saving,
    saveError,
    save,
    create,
    remove,
    hasMore: records.length < total,
    loadMore,
  };
}
