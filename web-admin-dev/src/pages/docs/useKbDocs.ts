/**
 * Стан сторінки «Знання»: кеш у пам'яті, фільтрація на клієнті.
 *
 * Усі записи завантажуються один раз; фільтри, пошук, сортування і facets
 * рахуються в пам'яті, тому зміна фільтра миттєва і не читає базу.
 * Перечитування — лише при створенні, збереженні чи видаленні.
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
import { placeValue, sortRecords, type SortKey } from "./docs-helpers";

export type KbStatus = "loading" | "idle" | "error";

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Джерело запису → «Місце». */
function sourceToPlace(value: string): string {
  return placeValue(value);
}

/**
 * Значення міток запису за полем фільтра.
 *
 * У базі мітки українські (`місце`, `тема`), а старі записи можуть мати
 * англійські ключі (`source`, `topic`). Фільтр не має знати, який ключ у
 * запису, — інакше «Тема» шукала б `topic` і не знаходила жодного запису.
 */
function labelValues(record: KnowledgeRecord, field: string): string[] {
  const labels = record.labels ?? {};
  if (field === "source" || field === "place" || field === "місце") {
    return labels.source ?? labels.місце ?? [];
  }
  if (field === "topic" || field === "тема") return labels.topic ?? labels.тема ?? [];
  return labels[field] ?? [];
}

function computeFacets(records: readonly KnowledgeRecord[]): KnowledgeFacets {
  const kinds = new Map<string, number>();
  const focus = new Map<number, number>();
  // Фіксовані поля: «Місце» (з source/місце) і «Тема» (topic/тема). Довільні
  // labels (file, group тощо) не стають фільтрами.
  const placeValues = new Map<string, number>();
  const topicValues = new Map<string, number>();
  for (const r of records) {
    kinds.set(r.kind, (kinds.get(r.kind) ?? 0) + 1);
    focus.set(r.focus, (focus.get(r.focus) ?? 0) + 1);
    for (const v of labelValues(r, "source")) {
      const p = sourceToPlace(v);
      placeValues.set(p, (placeValues.get(p) ?? 0) + 1);
    }
    for (const v of labelValues(r, "topic")) {
      topicValues.set(v, (topicValues.get(v) ?? 0) + 1);
    }
  }
  const fields: KnowledgeFacets["fields"] = [];
  if (placeValues.size > 0) {
    fields.push({
      field: "source",
      values: [...placeValues.entries()].map(([value, count]) => ({ value, count })),
    });
  }
  if (topicValues.size > 0) {
    fields.push({
      field: "topic",
      values: [...topicValues.entries()].map(([value, count]) => ({ value, count })),
    });
  }
  return {
    kinds: [...kinds.entries()].map(([kind, count]) => ({ kind, count })),
    focus: [...focus.entries()].map(([focus, count]) => ({ focus, count })),
    fields,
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

  const [grouping, setGrouping] = useState<string>("place");
  const [sort, setSort] = useState<SortKey>("updated-desc");
  const [expandAll, setExpandAll] = useState(true);

  const [openId, setOpenId] = useState<string | null>(null);
  const [record, setRecord] = useState<KnowledgeFull | null>(null);
  const [recordStatus, setRecordStatus] = useState<KbStatus>("idle");
  const [recordError, setRecordError] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");

  const loadAll = useCallback(async () => {
    setStatus("loading");
    try {
      // Воркер віддає не більше 25 записів за виклик (`MAX_LIMIT`), а в базі
      // їх 156. Тому читаємо сторінками, поки не зберемо всі: інакше список,
      // лічби фільтрів і пошук бачать лише першу сторінку.
      const all: KnowledgeRecord[] = [];
      let total = Number.POSITIVE_INFINITY;
      let offset = 0;
      while (all.length < total) {
        const res = await listKnowledge({ limit: 25, offset });
        total = res.total;
        if (res.records.length === 0) break;
        all.push(...res.records);
        offset += res.records.length;
      }
      setAllRecords(all);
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

  // Фільтрація на клієнті
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allRecords.filter((r) => {
      if (kind && r.kind !== kind) return false;
      if (focus !== null && r.focus !== focus) return false;
      for (const f of filters) {
        // «Місце» фільтрується через source-мітки
        if (f.field === "source" || f.field === "place" || f.field === "місце") {
          const places = labelValues(r, "source").map((v) => sourceToPlace(v));
          if (!places.includes(f.value)) return false;
        } else {
          if (!labelValues(r, f.field).includes(f.value)) return false;
        }
      }
      if (q) {
        const hay = `${r.title} ${r.note ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allRecords, kind, focus, filters, query]);

  const records = useMemo(() => sortRecords(filtered, sort), [filtered, sort]);

  const total = records.length;

  const toggleFilter = useCallback((field: string, value: string) => {
    // Нормалізуємо поле до "source" для «Місця»
    const normField = field === "place" || field === "місце" ? "source" : field;
    setFilters((current) => {
      const same = current.find((item) => item.field === normField);
      if (!value || same?.value === value)
        return current.filter((item) => item.field !== normField);
      return [...current.filter((item) => item.field !== normField), { field: normField, value }];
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

  const toggleExpandAll = useCallback(() => {
    setExpandAll((v) => !v);
  }, []);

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
    sort,
    setSort,
    expandAll,
    toggleExpandAll,
  };
}
