/**
 * «Знання» — список записів і аркуш деталі.
 *
 * Хедер (назва) — через оболонку. Далі: пошук і «+», фільтри інлайн,
 * перемикач групування, список (лише назва), аркуш із усіма полями.
 * @module web-admin-dev/src/pages/docs/DocsPage
 */

import { useEffect, useMemo, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { MenuModal } from "@wwwuabot/ui/menu";
import { CollectionToolbar, type ToolbarChip, type ToolbarPicker } from "@wwwuabot/ui/collection";
import { CollapsibleSection } from "@wwwuabot/ui/blocks/collapsible-section";
import { useKbDocs } from "./useKbDocs";
import { KnowledgeEditor } from "./KnowledgeEditor";
import { KbBody } from "./KbBody";
import type { KnowledgeKind } from "../../shared/api/kb.api";
import labels from "./docs-labels.json";
import {
  KIND_TEXT,
  FIELD_ICONS,
  FALLBACK_ICONS,
  BLANK,
  fieldLabel,
  byCount,
  groupRecords,
  formatDate,
} from "./docs-helpers";

type ShellContext = { setPageTitle: (title: string | null) => void };

export function DocsPage() {
  const kb = useKbDocs();
  const { kind, focus, filters, facets, setKind, setFocus, toggleFilter, grouping, setGrouping } =
    kb;
  const { setPageTitle } = useOutletContext<ShellContext>();
  const [editing, setEditing] = useState(false);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    setPageTitle(labels.title);
    return () => setPageTitle(null);
  }, [setPageTitle]);

  const closeAll = (): void => {
    setEditing(false);
    setCreating(false);
    kb.close();
  };

  const groups = useMemo(() => groupRecords(kb.records, grouping), [kb.records, grouping]);

  const pickers = useMemo<readonly ToolbarPicker[]>(() => {
    const kindValue = kind ? (KIND_TEXT[kind] ?? kind) : labels.filterAll;
    const focusValue =
      focus === 1 ? labels.focusOn : focus === 0 ? labels.focusOff : labels.filterAll;

    const base: ToolbarPicker[] = [
      {
        key: "kind",
        label: labels.filterKind,
        icon: "layers",
        value: kindValue,
        active: kind !== null,
        items: [
          {
            key: "all",
            label: labels.filterAll,
            selected: kind === null,
            onSelect: () => setKind(null),
          },
          ...(facets?.kinds ?? []).map((item) => {
            const k = item.kind as KnowledgeKind;
            return {
              key: item.kind,
              label: KIND_TEXT[k] ?? item.kind,
              selected: kind === k,
              onSelect: () => setKind(k),
            };
          }),
        ],
      },
      {
        key: "focus",
        label: labels.filterFocus,
        icon: "star",
        value: focusValue,
        active: focus !== null,
        items: [
          {
            key: "all",
            label: labels.filterAll,
            selected: focus === null,
            onSelect: () => setFocus(null),
          },
          {
            key: "1",
            label: labels.focusOn,
            selected: focus === 1,
            onSelect: () => setFocus(1),
          },
          {
            key: "0",
            label: labels.focusOff,
            selected: focus === 0,
            onSelect: () => setFocus(0),
          },
        ],
      },
    ];

    (facets?.fields ?? []).forEach((group, index) => {
      const current = filters.find((item) => item.field === group.field)?.value ?? "";
      base.push({
        key: `field:${group.field}`,
        label: fieldLabel(group.field),
        icon: FIELD_ICONS[group.field] ?? FALLBACK_ICONS[index % FALLBACK_ICONS.length],
        value: current || labels.filterAll,
        active: current !== "",
        items: [
          {
            key: "all",
            label: labels.filterAll,
            selected: current === "",
            onSelect: () => toggleFilter(group.field, ""),
          },
          ...byCount(group.values).map((item) => ({
            key: item.value,
            label: `${item.value} (${item.count})`,
            selected: current === item.value,
            onSelect: () => toggleFilter(group.field, item.value),
          })),
        ],
      });
    });

    return base;
  }, [kind, focus, filters, facets, setKind, setFocus, toggleFilter]);

  const chips = useMemo<readonly ToolbarChip[]>(() => {
    const list: ToolbarChip[] = [];
    if (kind) {
      list.push({
        key: "kind",
        label: `${labels.filterKind}: ${KIND_TEXT[kind]}`,
        action: `${labels.removeFilter}: ${labels.filterKind}`,
        onClear: () => setKind(null),
      });
    }
    if (focus !== null) {
      const v = focus === 1 ? labels.focusOn : labels.focusOff;
      list.push({
        key: "focus",
        label: `${labels.filterFocus}: ${v}`,
        action: `${labels.removeFilter}: ${labels.filterFocus}`,
        onClear: () => setFocus(null),
      });
    }
    for (const f of filters) {
      list.push({
        key: `field:${f.field}`,
        label: `${fieldLabel(f.field)}: ${f.value}`,
        action: `${labels.removeFilter}: ${fieldLabel(f.field)}`,
        onClear: () => toggleFilter(f.field, f.value),
      });
    }
    return list;
  }, [kind, focus, filters, setKind, setFocus, toggleFilter]);

  return (
    <>
      <div className="wb-page-body wb-page-body--docs">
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
              add={{ label: labels.newRecord, onClick: () => setCreating(true) }}
              chips={chips}
              filtered={{ shown: kb.records.length, total: kb.facets?.total ?? kb.records.length }}
            />
            <div className="wb-segmented" role="group" aria-label="Групування">
              <button
                type="button"
                className={`wb-segmented-btn${grouping === "place" ? " wb-segmented-btn--active" : ""}`}
                onClick={() => setGrouping("place")}
              >
                Місце
              </button>
              <button
                type="button"
                className={`wb-segmented-btn${grouping === "topic" ? " wb-segmented-btn--active" : ""}`}
                onClick={() => setGrouping("topic")}
              >
                Тема
              </button>
              <button
                type="button"
                className={`wb-segmented-btn${grouping === "none" ? " wb-segmented-btn--active" : ""}`}
                onClick={() => setGrouping("none")}
              >
                Без груп
              </button>
            </div>
          </div>

          {kb.status === "loading" ? (
            <div className="empty-state">
              <p className="empty-state-text">{labels.loading}</p>
            </div>
          ) : kb.status === "error" ? (
            <div className="empty-state">
              <p className="empty-state-text">
                {labels.loadFailed}: {kb.error}
              </p>
              <button className="wb-btn wb-btn-secondary" onClick={() => void kb.reload()}>
                {labels.retry}
              </button>
            </div>
          ) : kb.records.length === 0 ? (
            <div className="empty-state">
              <p className="empty-state-text">
                {kb.activeCount > 0 ? labels.noMatches : labels.empty}
              </p>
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
                    <CollapsibleSection
                      key={group.name || index}
                      title={group.name || "—"}
                      icon="folder"
                      meta={group.items.length}
                      surface
                      defaultOpen
                      tone={(index % 6) + 1}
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
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {kb.openId !== null && (
        <MenuModal
          title={kb.record?.title ?? kb.openId}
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
                    {Object.entries(kb.record.labels).flatMap(([field, values]) =>
                      values.map((value) => (
                        <span className="wb-chip wb-chip-sm" key={`${field}-${value}`}>
                          {fieldLabel(field)}: {value}
                        </span>
                      )),
                    )}
                  </div>
                  {kb.record.updated_at && (
                    <p className="wb-text-muted wb-text-sm">
                      Оновлено: {formatDate(kb.record.updated_at)}
                    </p>
                  )}
                  <KbBody text={kb.record.body} />
                  <div className="wb-tools-chips">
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
              onRemove={() => setCreating(false)}
              onCancel={() => setCreating(false)}
            />
          }
        />
      )}
    </>
  );
}
