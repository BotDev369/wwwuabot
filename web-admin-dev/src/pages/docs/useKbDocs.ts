/**
 * Стан сторінки документації: список, пошук і відкритий розділ.
 * Компонент лише рендерить — запити й переходи стану живуть тут (`docs/PROJECT_RULES.md` §3).
 *
 * @module web-admin-dev/src/pages/docs/useKbDocs
 */

import { useCallback, useEffect, useState } from "react";
import {
  listKbDocs,
  readKbSection,
  searchKb,
  type KbDoc,
  type KbSearchResult,
  type KbSection,
} from "../../shared/api/kb.api";

export type KbStatus = "loading" | "idle" | "error";

const SEARCH_DELAY = 300;
const MIN_QUERY = 2;

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function useKbDocs() {
  const [docs, setDocs] = useState<KbDoc[]>([]);
  const [status, setStatus] = useState<KbStatus>("loading");
  const [error, setError] = useState("");

  const [query, setQuery] = useState("");
  const [results, setResults] = useState<KbSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");

  const [openCode, setOpenCode] = useState<string | null>(null);
  const [section, setSection] = useState<KbSection | null>(null);
  const [sectionStatus, setSectionStatus] = useState<KbStatus>("idle");
  const [sectionError, setSectionError] = useState("");

  const load = useCallback(async () => {
    try {
      setDocs(await listKbDocs());
      setError("");
      setStatus("idle");
    } catch (e) {
      setError(messageOf(e));
      setStatus("error");
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- асинхронне завантаження: setState усередині load()
    setStatus("loading");
    void load();
  }, [load]);

  useEffect(() => {
    const text = query.trim();
    // Один символ — не пошук: він знайшов би пів бази й виглядав би як випадковість.
    if (text.length < MIN_QUERY) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      void (async () => {
        setSearching(true);
        try {
          const found = await searchKb(text);
          if (cancelled) return;
          setResults(found);
          setSearchError("");
        } catch (e) {
          if (!cancelled) setSearchError(messageOf(e));
        } finally {
          if (!cancelled) setSearching(false);
        }
      })();
    }, SEARCH_DELAY);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  /** Закрити читач: список лишається, вибір знімається. */
  const close = useCallback(() => {
    setOpenCode(null);
    setSection(null);
    setSectionStatus("idle");
    setSectionError("");
  }, []);

  const open = useCallback(async (code: string) => {
    setOpenCode(code);
    setSectionStatus("loading");
    setSectionError("");
    try {
      setSection(await readKbSection(code));
      setSectionStatus("idle");
    } catch (e) {
      setSectionError(messageOf(e));
      setSectionStatus("error");
    }
  }, []);

  const activeQuery = query.trim().length >= MIN_QUERY;

  return {
    docs,
    status,
    error,
    load,
    query,
    setQuery,
    /** Результати пошуку — лише коли запит довший за один символ. */
    results: activeQuery ? results : [],
    searching: activeQuery && searching,
    searchError,
    openCode,
    open,
    close,
    section,
    sectionStatus,
    sectionError,
  };
}
