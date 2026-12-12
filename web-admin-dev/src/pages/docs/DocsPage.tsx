/**
 * «Знання» — читач дерева записів в адмінці.
 *
 * Дерево, а не список документів: запис має назву, текст і батька, глибина не
 * обмежена. Заголовок розгортає гілку, назва відкриває текст у аркуші. Тому
 * великий запис може мати і власний текст, і діти — одне не ховає друге.
 *
 * @module web-admin-dev/src/pages/docs/DocsPage
 */

import { useState, type CSSProperties, type ReactElement } from "react";
import { Icon } from "@wwwuabot/shared";
import { MenuModal } from "@wwwuabot/ui/menu";
import { PageTopbar } from "../../layout/PageTopbar";
import { useKbDocs } from "./useKbDocs";
import { useDocsAccordion } from "./useDocsAccordion";
import type { KbNodeHit, KbTreeNode } from "../../shared/api/kb.api";
import { KbBody } from "./KbBody";
import labels from "./docs-labels.json";

/** Одна гілка дерева: перемикач дітей і кнопка «прочитати». */
function NodeBranch({
  node,
  depth,
  isOpen,
  onToggle,
  onOpen,
}: {
  node: KbTreeNode;
  depth: number;
  isOpen: (key: string) => boolean;
  onToggle: (key: string) => void;
  onOpen: (id: string) => void;
}): ReactElement {
  const key = `node:${node.id}`;
  const open = isOpen(key);
  const hasChildren = node.children.length > 0;

  return (
    <section
      className={depth > 0 ? "wb-group wb-group--sub" : "wb-group"}
      style={{ "--depth": depth } as CSSProperties}
    >
      <div className="wb-group-head kb-node-head">
        {hasChildren ? (
          <button
            type="button"
            className="wb-group-toggle kb-node-toggle"
            aria-expanded={open}
            aria-label={`${open ? labels.collapse : labels.expand}: ${node.title}`}
            onClick={() => onToggle(key)}
          >
            <Icon name={open ? "chevron-down" : "chevron-right"} size={16} />
          </button>
        ) : (
          <span className="kb-node-toggle" aria-hidden="true" />
        )}
        <button type="button" className="wb-menu-item kb-node-open" onClick={() => onOpen(node.id)}>
          <span className="wb-menu-item-text">
            <span className="wb-menu-item-label">{node.title}</span>
          </span>
          <span className="wb-menu-item-more">
            <Icon name="chevron-right" size={18} />
          </span>
        </button>
      </div>
      {open && hasChildren && (
        <div className="wb-group-body">
          {node.children.map((child) => (
            <NodeBranch
              key={child.id}
              node={child}
              depth={depth + 1}
              isOpen={isOpen}
              onToggle={onToggle}
              onOpen={onOpen}
            />
          ))}
        </div>
      )}
    </section>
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

  const accordion = useDocsAccordion();
  const [showSettings, setShowSettings] = useState(false);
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
                <button
                  type="button"
                  className="wb-tools-add"
                  aria-label={labels.settings}
                  title={labels.settings}
                  onClick={() => setShowSettings(true)}
                >
                  <Icon name="settings" />
                </button>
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
            <div className="wb-group-body">
              {tree.map((item) => (
                <NodeBranch
                  key={item.id}
                  node={item}
                  depth={0}
                  isOpen={accordion.isOpen}
                  onToggle={accordion.toggle}
                  onOpen={(id) => void open(id)}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      {showSettings && (
        <MenuModal
          title={labels.settingsTitle}
          onClose={() => setShowSettings(false)}
          content={
            <div className="wb-tools">
              <p className="wb-text-muted">{labels.treeSettings}</p>
              <div className="wb-sheet-actions">
                <button
                  type="button"
                  className="wb-btn wb-btn-secondary"
                  onClick={() => setShowSettings(false)}
                >
                  {labels.done}
                </button>
              </div>
            </div>
          }
        />
      )}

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
                  <div className="wb-tools-chips">
                    <span className="wb-text-xs wb-text-muted">{labels.linked}</span>
                    {node.children.map((child) => (
                      <button
                        key={child.id}
                        type="button"
                        className="wb-chip wb-tools-chip"
                        onClick={() => void open(child.id)}
                      >
                        {child.title}
                      </button>
                    ))}
                  </div>
                )}
              </>
            ) : null
          }
        />
      )}
    </>
  );
}
