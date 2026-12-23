/**
 * «Знання» — список записів і аркуш деталі.
 *
 * Хедер (назва) — через оболонку. Далі: пошук і фільтри, перемикач
 * групування (wb-tabs), список (лише назва + місце), аркуш із усіма полями.
 * @module web-admin-dev/src/pages/docs/DocsPage
 */
import { useLayoutEffect, useMemo, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { Icon } from "@wwwuabot/shared";
import { MenuModal } from "@wwwuabot/ui/menu";
import { CollectionToolbar } from "@wwwuabot/ui/collection";
import { CollapsibleSection } from "@wwwuabot/ui/blocks/collapsible-section";
import { useKbDocs } from "./useKbDocs";
import { KnowledgeEditor } from "./KnowledgeEditor";
import { KbBody } from "./KbBody";

import labels from "./docs-labels.json";
import {
  ABOUT_KEYS,
  KIND_TEXT,
  BLANK,
  aboutValue,
  fieldLabel,
  groupRecords,
  formatDate,
  GROUP_OPTIONS,
  recordPlace,
} from "./docs-helpers";
import { buildPickers, buildChips } from "./docs-pickers";
type ShellContext = {
  setPageTitle: (title: string | null) => void;
};

export function DocsPage() {
  const kb = useKbDocs();
  const {
    kind,
    focus,
    filters,
    facets,
    setKind,
    setFocus,
    toggleFilter,
    grouping,
    setGrouping,
    sort,
    setSort,
    expandAll,
    toggleExpandAll,
  } = kb;
  const { setPageTitle } = useOutletContext<ShellContext>();
  const [editing, setEditing] = useState(false);
  const [creating, setCreating] = useState(false);

  // Заголовок ставимо до першого кадру, щоб у хедері не блимала назва застосунку.
  useLayoutEffect(() => {
    setPageTitle(labels.title);
    return () => setPageTitle(null);
  }, [setPageTitle]);

  const closeAll = (): void => {
    setEditing(false);
    setCreating(false);
    kb.close();
  };

  const groups = useMemo(() => groupRecords(kb.records, grouping), [kb.records, grouping]);

  // Фіксовані фільтри: Місце (place), Тип (kind), Фокус, Стосується (about)
  const pickers = useMemo(
    () =>
      buildPickers({
        kind,
        focus,
        filters,
        facets,
        sort,
        setKind,
        setFocus,
        toggleFilter,
        setSort,
      }),
    [kind, focus, filters, facets, sort, setKind, setFocus, toggleFilter, setSort],
  );

  const chips = useMemo(
    () =>
      buildChips({
        kind,
        focus,
        filters,
        setKind,
        setFocus,
        toggleFilter,
      }),
    [kind, focus, filters, setKind, setFocus, toggleFilter],
  );

  return (
    <div className="wb-page-scroll">
      <div className="wb-page">
        <div className="wb-page-sticky">
          <CollectionToolbar
            query={kb.query}
            onQueryChange={kb.setQuery}
            searchLabel={labels.searchPlaceholder}
            pickersBelow
            pickers={pickers}
            view={{ layout: "rows", columns: 2 }}
            onViewChange={() => {}}
            showViewSwitch={false}
            toggleAll={{ open: expandAll, onToggle: toggleExpandAll, what: "групи" }}
            add={{ label: labels.newRecord, onClick: () => setCreating(true) }}
            chips={chips}
            filtered={{ shown: kb.records.length, total: kb.facets?.total ?? kb.records.length }}
            grouping={{
              value: grouping,
              options: GROUP_OPTIONS,
              onChange: setGrouping,
              label: "Групування",
            }}
          />
        </div>

        {kb.status === "loading" ? (
          <div className="wb-empty">
            <p className="wb-empty-text">{labels.loading}</p>
          </div>
        ) : kb.status === "error" ? (
          <div className="wb-empty">
            <span className="wb-empty-icon">
              <Icon name="warning" size={32} />
            </span>
            <p className="wb-text-red">
              {labels.loadFailed}: {kb.error}
            </p>
            <button className="wb-btn wb-btn-secondary" onClick={() => void kb.reload()}>
              {labels.retry}
            </button>
          </div>
        ) : kb.records.length === 0 ? (
          <div className="wb-empty">
            <span className="wb-empty-icon">
              <Icon name={kb.activeCount > 0 ? "search" : "book"} size={32} />
            </span>
            <p className="wb-empty-text">{kb.activeCount > 0 ? labels.noMatches : labels.empty}</p>
            {kb.activeCount > 0 ? (
              <button className="wb-btn wb-btn-secondary" onClick={kb.clearFilters}>
                {labels.filterReset}
              </button>
            ) : (
              <button className="wb-btn wb-btn-primary" onClick={() => setCreating(true)}>
                {labels.newRecord}
              </button>
            )}
          </div>
        ) : (
          <>
            {grouping === "none" ? (
              <div className="wb-menu-list">
                {kb.records.map((record) => (
                  <button
                    key={record.id}
                    type="button"
                    className="wb-menu-item"
                    onClick={() => {
                      setEditing(false);
                      void kb.open(record.id);
                    }}
                  >
                    <span className="wb-menu-item-text">
                      <span className="wb-menu-item-label">{record.title}</span>
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <div className="wb-menu-list">
                {groups.map((group, index) => (
                  <div key={`${group.name || index}-${expandAll}`} className="wb-mb-3">
                    <CollapsibleSection
                      title={group.name || "—"}
                      icon="folder"
                      meta={group.items.length}
                      surface
                      tone={(index % 6) + 1}
                      defaultOpen={expandAll}
                    >
                      <div className="wb-menu-list">
                        {group.items.map((record) => (
                          <button
                            key={record.id}
                            type="button"
                            className="wb-menu-item"
                            onClick={() => {
                              setEditing(false);
                              void kb.open(record.id);
                            }}
                          >
                            <span className="wb-menu-item-text">
                              <span className="wb-menu-item-label">{record.title}</span>
                            </span>
                          </button>
                        ))}
                      </div>
                    </CollapsibleSection>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {kb.openId !== null && (
          <MenuModal
            key={editing ? "edit" : "view"}
            title={editing ? labels.editTitle : (kb.record?.title ?? kb.openId)}
            onClose={closeAll}
            content={
              kb.recordStatus === "loading" ? (
                <p className="wb-text-muted">{labels.loading}</p>
              ) : kb.recordStatus === "error" ? (
                <p className="wb-text-red">
                  {labels.openFailed}: {kb.recordError}
                </p>
              ) : kb.record ? (
                editing ? (
                  <KnowledgeEditor
                    key={kb.record.id}
                    record={kb.record}
                    saving={kb.saving}
                    error={kb.saveError}
                    onSave={(input) => {
                      void kb.save(input).then((ok) => {
                        if (ok) setEditing(false);
                      });
                    }}
                    onRemove={() => void kb.remove()}
                    onCancel={() => setEditing(false)}
                  />
                ) : (
                  <>
                    <div className="wb-tools-chips">
                      <span className="wb-chip wb-chip-sm">{KIND_TEXT[kb.record.kind]}</span>
                      {kb.record.focus === 1 && (
                        <span className="wb-chip wb-chip-sm">{labels.focusOn}</span>
                      )}
                      <span className="wb-chip wb-chip-sm">
                        {labels.placeField}: {recordPlace(kb.record)}
                      </span>
                      {ABOUT_KEYS.filter((key) =>
                        (kb.record?.labels.about ?? []).includes(key),
                      ).map((key) => (
                        <span className="wb-chip wb-chip-sm" key={`about-${key}`}>
                          {labels.aboutField}: {aboutValue(key)}
                        </span>
                      ))}
                      {Object.entries(kb.record.labels).flatMap(([field, values]) => {
                        if (
                          field === "about" ||
                          field === "place" ||
                          field === "source" ||
                          field === "місце" ||
                          field === "topic" ||
                          field === "тема"
                        ) {
                          return [];
                        }
                        return values.map((value) => (
                          <span className="wb-chip wb-chip-sm" key={`${field}-${value}`}>
                            {fieldLabel(field)}: {value}
                          </span>
                        ));
                      })}
                    </div>
                    {kb.record.updated_at && (
                      <p className="wb-text-muted wb-text-sm">
                        Оновлено: {formatDate(kb.record.updated_at)}
                      </p>
                    )}
                    <KbBody text={kb.record.body} title={kb.record.title} />
                    <div className="wb-page-actions">
                      <button className="wb-btn wb-btn-primary" onClick={() => setEditing(true)}>
                        {labels.edit}
                      </button>
                      <button className="wb-btn wb-btn-secondary" onClick={closeAll}>
                        {labels.close}
                      </button>
                    </div>
                  </>
                )
              ) : null
            }
          />
        )}

        {creating && (
          <MenuModal
            title={labels.newRecord}
            onClose={() => setCreating(false)}
            content={
              <KnowledgeEditor
                record={BLANK}
                saving={kb.saving}
                error={kb.saveError}
                onSave={(input) => {
                  void kb.create(input).then((ok) => {
                    if (ok) setCreating(false);
                  });
                }}
                onCancel={() => setCreating(false)}
              />
            }
          />
        )}
      </div>
    </div>
  );
}
