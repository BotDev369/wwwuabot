/**
 * Стан сторінки «Знання»: кеш у пам'яті, фільтрація на клієнті.
 *
 * Усі записи завантажуються один раз; фільтри, пошук і facets рахуються в
 * пам'яті, тому зміна фільтра миттєва і не читає базу. Перечитування — лише
 * при створенні, збереженні чи видаленні.
 * @module web-admin-dev/src/pages/docs/useKbDocs
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  createKnowledge,
  deleteKnowledge,
  listKnowledge,
  readKnowledge,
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

function computeFacets(records: readonly KnowledgeRecord[]): KnowledgeFacets {
  const kinds = new Map<string, number>();
  const focus = new Map<number, number>();
  const fieldValues = new Map<string, Map<string, number>>();
  for (const r of records) {
    kinds.set(r.kind, (kinds.get(r.kind) ?? 0) + 1);
    focus.set(r.focus, (focus.get(r.focus) ?? 0) + 1);
    for (const [field, values] of Object.entries(r.labels ?? {})) {
      if (!fieldValues.has(field)) fieldValues.set(field, new Map());
      const m = fieldValues.get(field)!;
      for (const v of values) m.set(v, (m.get(v) ?? 0) + 1);
    }
  }
  return {
    kinds: [...kinds.entries()].map(([kind, count]) => ({ kind, count })),
    focus: [...focus.entries()].map(([focus, count]) => ({ focus, count })),
    fields: [...fieldValues.entries()].map(([field, m]) => ({
      field,
      values: [...m.entries()].map(([value, count]) => ({ value, count })),
    })),
    total: records.length,
  };
}

export function useKbDocs() {
  const [allRecords, setAllRecords] = useState<readonly KnowledgeRecord[]>([]);
  const [status, setStatus] = useState<KbStatus>("loading");
  const [error, setError] = useState("");

  const [filters, setFilters] = useState<readonly KnowledgeFilter[]>([]);
  const [kind, setKind] = useState<KnowledgeKind | null>(null);
  const [focus, setFocus] = useState<0 | 1 | null>(null);
  const [query, setQuery] = useState("");

  const [grouping, setGrouping] = useState<"place" | "topic" | "none">("place");

  const [openId, setOpenId] = useState<string | null>(null);
  const [record, setRecord] = useState<KnowledgeFull | null>(null);
  const [recordStatus, setRecordStatus] = useState<KbStatus>("idle");
  const [recordError, setRecordError] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");

  const loadAll = useCallback(async () => {
    setStatus("loading");
    try {
      const res = await listKnowledge({ limit: 1000 });
      setAllRecords(res.records);
      setError("");
      setStatus("idle");
    } catch (e) {
      setError(messageOf(e));
      setStatus("error");
    }
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      if (!alive) return;
      await loadAll();
    })();
    return () => {
      alive = false;
    };
  }, [loadAll]);

  const facets = useMemo(() => computeFacets(allRecords), [allRecords]);

  const records = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allRecords.filter((r) => {
      if (kind && r.kind !== kind) return false;
      if (focus !== null && r.focus !== focus) return false;
      for (const f of filters) {
        const vals = r.labels?.[f.field] ?? [];
        if (!vals.includes(f.value)) return false;
      }
      if (q) {
        const hay = `${r.title} ${r.note ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allRecords, kind, focus, filters, query]);

  const total = records.length;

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

  const refresh = useCallback(() => {
    void loadAll();
  }, [loadAll]);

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
    reload: loadAll,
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
    hasMore: false,
    loadMore: async () => {},
    grouping,
    setGrouping,
  };
}
