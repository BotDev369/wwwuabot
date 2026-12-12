/**
 * Стан розгорнутих груп «Документації»: тема й документ. Це вибір людини, а не
 * налаштування сервера, тож він живе в `localStorage` (той самий підхід, що в
 * `web-platform-dev/src/pages/trackers/useGroupAccordion.ts`).
 *
 * @module web-admin-dev/src/pages/docs/useDocsAccordion
 */

import { useCallback, useState } from "react";

const STORAGE_KEY = "wb-docs-open";

function readOpen(): Set<string> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed: unknown = raw === null ? [] : JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((key): key is string => typeof key === "string"));
  } catch {
    return new Set();
  }
}

function writeOpen(open: Set<string>): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...open]));
  } catch {
    // Сховище недоступне (приватний режим) — стан лишається в пам'яті сесії.
  }
}

export interface DocsAccordion {
  isOpen: (key: string) => boolean;
  toggle: (key: string) => void;
}

export function useDocsAccordion(): DocsAccordion {
  const [open, setOpen] = useState<Set<string>>(readOpen);

  const toggle = useCallback((key: string) => {
    setOpen((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      writeOpen(next);
      return next;
    });
  }, []);

  const isOpen = useCallback((key: string) => open.has(key), [open]);

  return { isOpen, toggle };
}
