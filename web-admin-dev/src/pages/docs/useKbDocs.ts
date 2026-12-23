/**
 * Стан сторінки «Знання»: один рядок кеша бази, фільтрація на клієнті.
 * Читання `knowledge_cache` — один раз при відкритті; фільтри й відкриття
 * запису працюють із пам'яті. Перечитування — після зміни запису.
 * @module web-admin-dev/src/pages/docs/useKbDocs
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  createKnowledge,
  deleteKnowledge,
  listAllKnowledge,
  readKnowledge,
  saveKnowledge,
  type KnowledgeFacets,
  type KnowledgeFilter,
  type KnowledgeFull,
  type KnowledgeInput,
  type KnowledgeKind,
  type KnowledgeRecord,
} from "../../shared/api/kb.api";
import { isAbout, recordPlaceKey, sortRecords, type SortKey } from "./docs-helpers";

export type KbStatus = "loading" | "idle" | "error";

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function labelValues(record: KnowledgeRecord, field: string): string[] {
  return record.labels?.[field] ?? [];
}

function aboutValues(record: KnowledgeRecord): string[] {
  return labelValues(record, "about").filter(isAbout);
}

function computeFacets(records: readonly KnowledgeRecord[]): KnowledgeFacets {
  const kinds = new Map<string, number>();
  const focus = new Map<number, number>();
  const places = new Map<string, number>();
  const about = new Map<string, number>();
  for (const r of records) {
    kinds.set(r.kind, (kinds.get(r.kind) ?? 0) + 1);
    focus.set(r.focus, (focus.get(r.focus) ?? 0) + 1);
    const place = recordPlaceKey(r);
    if (place) places.set(place, (places.get(place) ?? 0) + 1);
    for (const v of aboutValues(r)) about.set(v, (about.get(v) ?? 0) + 1);
  }
  return {
    kinds: [...kinds.entries()].map(([kind, count]) => ({ kind, count })),
    focus: [...focus.entries()].map(([focus, count]) => ({ focus, count })),
    fields: [
      {
        field: "place",
        values: [...places.entries()].map(([value, count]) => ({ value, count })),
      },
      {
        field: "about",
        values: [...about.entries()].map(([value, count]) => ({ value, count })),
      },
    ],
    places: [...places.entries()].map(([place, count]) => ({ place, count })),
    about: [...about.entries()].map(([value, count]) => ({ value, count })),
    total: records.length,
  };
}

export function useKbDocs() {
  const [allRecords, setAllRecords] = useState<readonly KnowledgeFull[]>([]);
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
      // Один рядок кеша в базі тримає всі записи. Сторінка читає лише його —
      // жодного сканування `knowledge` і жодної пагінації.
      const res = await listAllKnowledge();
      setAllRecords(res.records ?? []);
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

  // Текст для пошуку рахуємо один раз на знімок, а не на кожне натискання:
  // тіла всіх записів разом — понад мегабайт.
  const haystacks = useMemo(() => {
    const map = new Map<string, string>();
    for (const r of allRecords) map.set(r.id, `${r.title} ${r.body ?? r.note ?? ""}`.toLowerCase());
    return map;
  }, [allRecords]);

  // Фільтрація на клієнті: «Місце» — одне значення, «Стосується» — хоч одне
  // з вибраних, решта міток — точний збіг.
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const placeFilters = filters.filter((f) => f.field === "place").map((f) => f.value);
    const aboutFilters = filters.filter((f) => f.field === "about").map((f) => f.value);
    const otherFilters = filters.filter((f) => f.field !== "place" && f.field !== "about");
    return allRecords.filter((r) => {
      if (kind && r.kind !== kind) return false;
      if (focus !== null && r.focus !== focus) return false;
      if (placeFilters.length && !placeFilters.includes(recordPlaceKey(r))) return false;
      if (aboutFilters.length) {
        const vals = aboutValues(r);
        if (!aboutFilters.some((value) => vals.includes(value))) return false;
      }
      for (const f of otherFilters) {
        if (!labelValues(r, f.field).includes(f.value)) return false;
      }
      if (q && !(haystacks.get(r.id) ?? "").includes(q)) return false;
      return true;
    });
  }, [allRecords, haystacks, kind, focus, filters, query]);

  const records = useMemo(() => sortRecords(filtered, sort), [filtered, sort]);

  const total = records.length;

  const toggleFilter = useCallback((field: string, value: string) => {
    setFilters((current) => {
      if (field === "about") {
        if (!value) return current.filter((item) => item.field !== "about");
        const exists = current.some((item) => item.field === "about" && item.value === value);
        if (exists)
          return current.filter((item) => !(item.field === "about" && item.value === value));
        // «Весь проєкт» не змішується з іншими значеннями.
        return [...current.filter((item) => item.field !== "about"), { field: "about", value }];
      }
      if (field === "place") {
        const same = current.find((item) => item.field === "place");
        if (!value || same?.value === value)
          return current.filter((item) => item.field !== "place");
        return [...current.filter((item) => item.field !== "place"), { field: "place", value }];
      }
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

  const open = useCallback(
    async (id: string) => {
      setOpenId(id);
      setSaveError("");
      // Тіло вже прийшло в рядку кеша: відкриття запису не читає базу.
      const cached = allRecords.find((item) => item.id === id);
      if (cached) {
        setRecord(cached);
        setRecordError("");
        setRecordStatus("idle");
        return;
      }
      setRecordStatus("loading");
      try {
        setRecord(await readKnowledge(id));
        setRecordError("");
        setRecordStatus("idle");
      } catch (e) {
        setRecord(null);
        setRecordError(messageOf(e));
        setRecordStatus("error");
      }
    },
    [allRecords],
  );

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
        setOpenId(created.id);
        setRecord(created);
        setRecordError("");
        setRecordStatus("idle");
        refresh();
        return true;
      } catch (e) {
        setSaveError(messageOf(e));
        return false;
      } finally {
        setSaving(false);
      }
    },
    [refresh],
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
