/**
 * «Знання» — список груп, а не голе дерево.
 *
 * Список із 48 назв поспіль не читається: людина не знає, з чого почати й що
 * лежить усередині. Тому сторінка показує корені дерева картками: назва, перший
 * рядок тіла і кількість записів. Тап відкриває аркуш із текстом групи й
 * рядками дітей — діти читаються так само, без вкладених перемикачів.
 *
 * @module web-admin-dev/src/pages/docs/DocsPage
 */

import { type ReactElement } from "react";
import { Icon } from "@wwwuabot/shared";
import { MenuModal } from "@wwwuabot/ui/menu";
import { PageTopbar } from "../../layout/PageTopbar";
import { useKbDocs } from "./useKbDocs";
import type { KbNodeHit, KbNode } from "../../shared/api/kb.api";
import { KbBody } from "./KbBody";
import labels from "./docs-labels.json";

/** «1 запис», «2 записи», «5 записів» — число без слова не читається. */
function countText(n: number): string {
  const tail = n % 100;
  if (tail >= 11 && tail <= 14) return `${n} ${labels.countMany}`;
  const last = n % 10;
  if (last === 1) return `${n} ${labels.countOne}`;
  if (last >= 2 && last <= 4) return `${n} ${labels.countFew}`;
  return `${n} ${labels.countMany}`;
}

/** Перший рядок тіла без заголовка: список має пояснювати назву, а не повторювати її. */
function noteOf(text: string | undefined): string {
  if (!text) return "";
  const lines = text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#") && line !== "---");
  const note = (lines[0] ?? "").replace(/[`*]/g, "").trim();
  return note.length > 140 ? `${note.slice(0, 137).trimEnd()}…` : note;
}

/** Рядок списку: назва, пояснення і кількість дітей. */
function NodeRow({
  node,
  childCount,
  onOpen,
}: {
  node: KbNode;
  childCount: number;
  onOpen: (id: string) => void;
}): ReactElement {
  const note = noteOf(node.note);

  return (
    <button type="button" className="wb-menu-item" onClick={() => onOpen(node.id)}>
      <span className="wb-menu-item-text">
        <span className="wb-menu-item-label">{node.title}</span>
        {note && <span className="wb-menu-item-meta">{note}</span>}
      </span>
      <span className="wb-menu-item-more">
        {childCount > 0 ? countText(childCount) : <Icon name="chevron-right" size={18} />}
      </span>
    </button>
  );
}

export function DocsPage() {
  const {
    tree,
    total,
    status,
    error,
    load,
    query,
    setQuery,
    results,
    searching,
    searchError,
    openId,
    open,
    close,
    node,
    nodeStatus,
    nodeError,
  } = useKbDocs();

  const searchingNow = query.trim().length >= 2;

  return (
    <>
      <PageTopbar>
        <div className="wb-topbar-left">
          <h1 className="wb-topbar-title">{labels.title}</h1>
          {total > 0 && <span className="wb-count">{total}</span>}
        </div>
      </PageTopbar>

      <div className="wb-page-body wb-page-body--docs">
        <div className="wb-page">
          <div className="wb-page-sticky">
            <div className="wb-tools">
              <div className="wb-tools-bar">
                <input
                  type="text"
                  className="wb-input"
                  placeholder={labels.searchPlaceholder}
                  aria-label={labels.searchPlaceholder}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </div>
              {query.trim() && (
                <div className="wb-tools-chips">
                  <button
                    type="button"
                    className="wb-chip wb-tools-chip"
                    aria-label={`${labels.clearChip}: «${query.trim()}»`}
                    onClick={() => setQuery("")}
                  >
                    «{query.trim()}»
                    <Icon name="close" size={12} />
                  </button>
                </div>
              )}
            </div>
          </div>

          {status === "loading" ? (
            <div className="empty-state">
              <p className="empty-state-text">{labels.loading}</p>
            </div>
          ) : status === "error" ? (
            <div className="empty-state">
              <p className="empty-state-text">
                {labels.loadFailed}: {error}
              </p>
              <button className="wb-btn wb-btn-secondary" onClick={() => void load()}>
                {labels.retry}
              </button>
            </div>
          ) : searchingNow ? (
            searching ? (
              <p className="wb-text-muted">{labels.searching}</p>
            ) : results.length === 0 ? (
              <p className="wb-text-muted">{searchError || labels.searchEmpty}</p>
            ) : (
              <div className="wb-menu-list">
                {results.map((row: KbNodeHit) => (
                  <button
                    key={row.id}
                    type="button"
                    className="wb-menu-item"
                    onClick={() => void open(row.id)}
                  >
                    <span className="wb-menu-item-text">
                      <span className="wb-menu-item-label">{row.title}</span>
                      {row.snippet && (
                        <span className="wb-menu-item-meta">
                          <span>{row.snippet}</span>
                        </span>
                      )}
                    </span>
                  </button>
                ))}
              </div>
            )
          ) : tree.length === 0 ? (
            <div className="empty-state">
              <p className="empty-state-text">{labels.empty}</p>
            </div>
          ) : (
            <>
              <p className="wb-text-xs wb-text-muted">{labels.hint}</p>
              <div className="wb-menu-list">
                {tree.map((item) => (
                  <NodeRow
                    key={item.id}
                    node={item}
                    childCount={item.children.length}
                    onOpen={(id) => void open(id)}
                  />
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      {openId !== null && (
        <MenuModal
          title={node && node.id === openId ? node.title : openId}
          header={
            node && node.path.length > 1 ? (
              <p className="wb-text-xs wb-text-muted">{node.path.join(" / ")}</p>
            ) : undefined
          }
          onClose={close}
          content={
            nodeStatus === "loading" ? (
              <p className="wb-text-muted">{labels.loading}</p>
            ) : nodeStatus === "error" ? (
              <p className="wb-text-red">
                {labels.openFailed}: {nodeError}
              </p>
            ) : node ? (
              <>
                <KbBody text={node.body} />

                {node.children.length > 0 && (
                  <>
                    <p className="wb-text-xs wb-text-muted kb-children-title">{labels.linked}</p>
                    <div className="wb-menu-list">
                      {node.children.map((child) => (
                        <NodeRow
                          key={child.id}
                          node={child}
                          childCount={0}
                          onOpen={(id) => void open(id)}
                        />
                      ))}
                    </div>
                  </>
                )}
              </>
            ) : null
          }
        />
      )}
    </>
  );
}
