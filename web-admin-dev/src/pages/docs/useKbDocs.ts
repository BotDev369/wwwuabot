/**
 * Стан сторінки «Знання»: дерево записів, пошук і відкритий запис.
 * Компонент лише рендерить — запити й переходи стану живуть тут (`docs/PROJECT_RULES.md` §3).
 *
 * Дерево збирається з плоского списку в пам'яті: база віддає батька кожного
 * запису, а порядок — це `position` серед сусідів. Глибина не обмежена, тому
 * обхід рекурсивний.
 *
 * @module web-admin-dev/src/pages/docs/useKbDocs
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  listKbTree,
  readKbNode,
  searchKbTree,
  type KbNode,
  type KbNodeBody,
  type KbNodeHit,
  type KbTreeNode,
} from "../../shared/api/kb.api";

export type KbStatus = "loading" | "idle" | "error";

const SEARCH_DELAY = 300;
const MIN_QUERY = 2;

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Плоский список → дерево. Запис без батька в списку стає коренем. */
function buildTree(rows: readonly KbNode[]): KbTreeNode[] {
  const byId = new Map<string, KbTreeNode>();
  for (const row of rows) byId.set(row.id, { ...row, children: [] });

  const roots: KbTreeNode[] = [];
  for (const node of byId.values()) {
    const parent = node.parent_id === null ? null : byId.get(node.parent_id);
    if (parent) parent.children.push(node);
    else roots.push(node);
  }

  const sort = (list: KbTreeNode[]): void => {
    list.sort((a, b) => a.position - b.position || a.id.localeCompare(b.id));
    for (const node of list) sort(node.children);
  };
  sort(roots);
  return roots;
}

export function useKbDocs() {
  const [rows, setRows] = useState<KbNode[]>([]);
  const [status, setStatus] = useState<KbStatus>("loading");
  const [error, setError] = useState("");

  const [query, setQuery] = useState("");
  const [results, setResults] = useState<KbNodeHit[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");

  const [openId, setOpenId] = useState<string | null>(null);
  const [node, setNode] = useState<KbNodeBody | null>(null);
  const [nodeStatus, setNodeStatus] = useState<KbStatus>("idle");
  const [nodeError, setNodeError] = useState("");

  const load = useCallback(async () => {
    try {
      setRows(await listKbTree());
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
    // Один символ — не пошук: він знайшов би пів дерева й виглядав би як випадковість.
    if (text.length < MIN_QUERY) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      void (async () => {
        setSearching(true);
        try {
          const found = await searchKbTree(text);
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

  const tree = useMemo(() => buildTree(rows), [rows]);

  /** Закрити аркуш: дерево лишається, вибір знімається. */
  const close = useCallback(() => {
    setOpenId(null);
    setNode(null);
    setNodeStatus("idle");
    setNodeError("");
  }, []);

  const open = useCallback(async (id: string) => {
    setOpenId(id);
    setNodeStatus("loading");
    setNodeError("");
    try {
      setNode(await readKbNode(id));
      setNodeStatus("idle");
    } catch (e) {
      setNodeError(messageOf(e));
      setNodeStatus("error");
    }
  }, []);

  const activeQuery = query.trim().length >= MIN_QUERY;

  return {
    tree,
    total: rows.length,
    status,
    error,
    load,
    query,
    setQuery,
    /** Результати пошуку — лише коли запит довший за один символ. */
    results: activeQuery ? results : [],
    searching: activeQuery && searching,
    searchError,
    openId,
    open,
    close,
    node,
    nodeStatus,
    nodeError,
  };
}
