import { useState, useMemo } from "react";
import { type IconName } from "@wwwuabot/shared";
import { CollectionToolbar } from "@wwwuabot/ui/collection";
import { CollapsibleSection } from "@wwwuabot/ui/blocks/collapsible-section";
import { MenuModal } from "@wwwuabot/ui/menu";
import data from "../mocks/knowledge.json";

type KbRecord = {
  id: string;
  title: string;
  kind: string;
  focus: number;
  updated_at: string;
  labels: { [key: string]: string[] };
};

const KIND_LABELS: Record<string, string> = {
  fact: "Факт",
  procedure: "Процедура",
  note: "Нотатка",
};

const GROUP_OPTIONS = [
  { key: "none", label: "Без груп" },
  { key: "place", label: "Місце" },
  { key: "topic", label: "Тема" },
  { key: "kind", label: "Тип" },
  { key: "focus", label: "Фокус" },
  { key: "date", label: "Дата" },
];

const SORT_OPTIONS = [
  { key: "updated_desc", label: "Оновлено ↓" },
  { key: "updated_asc", label: "Оновлено ↑" },
  { key: "title_asc", label: "Назва А-Я" },
  { key: "title_desc", label: "Назва Я-А" },
];

function placeOf(r: KbRecord): string {
  const vals = r.labels?.source ?? [];
  if (vals.includes("document")) return "GitHub";
  if (vals.includes("tree")) return "База";
  return "—";
}

function groupKey(r: KbRecord, grouping: string): string {
  switch (grouping) {
    case "place":
      return placeOf(r);
    case "topic":
      return r.labels?.topic?.[0] ?? "Без теми";
    case "kind":
      return KIND_LABELS[r.kind] ?? r.kind;
    case "focus":
      return r.focus === 1 ? "Фокус" : "Без фокусу";
    case "date":
      return r.updated_at.slice(0, 7);
    default:
      return "";
  }
}

function sortRecords(recs: KbRecord[], sort: string): KbRecord[] {
  const copy = [...recs];
  switch (sort) {
    case "updated_asc":
      return copy.sort((a, b) => a.updated_at.localeCompare(b.updated_at));
    case "title_asc":
      return copy.sort((a, b) => a.title.localeCompare(b.title, "uk"));
    case "title_desc":
      return copy.sort((a, b) => b.title.localeCompare(a.title, "uk"));
    default:
      return copy.sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  }
}

export function KnowledgeScreen() {
  const [query, setQuery] = useState("");
  const [grouping, setGrouping] = useState("none");
  const [sort, setSort] = useState("updated_desc");
  const [expandAll, setExpandAll] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [filterPlace, setFilterPlace] = useState<string | null>(null);
  const [filterKind, setFilterKind] = useState<string | null>(null);
  const [filterFocus, setFilterFocus] = useState<string | null>(null);

  const records = data.records as KbRecord[];

  const filtered = useMemo(() => {
    let r = records;
    if (query.trim()) {
      const q = query.toLowerCase();
      r = r.filter((rec) => rec.title.toLowerCase().includes(q));
    }
    if (filterPlace) r = r.filter((rec) => placeOf(rec) === filterPlace);
    if (filterKind) r = r.filter((rec) => rec.kind === filterKind);
    if (filterFocus)
      r = r.filter((rec) => (filterFocus === "focus" ? rec.focus === 1 : rec.focus === 0));
    return sortRecords(r, sort);
  }, [records, query, filterPlace, filterKind, filterFocus, sort]);

  const groups = useMemo(() => {
    if (grouping === "none") return null;
    const map = new Map<string, KbRecord[]>();
    for (const r of filtered) {
      const k = groupKey(r, grouping);
      if (!map.has(k)) map.set(k, []);
      map.get(k)!.push(r);
    }
    return Array.from(map.entries()).map(([name, items]) => ({ name, items }));
  }, [filtered, grouping]);

  const openRecord = filtered.find((r) => r.id === openId) ?? records.find((r) => r.id === openId);

  const mkItems = (items: { label: string; onSelect: () => void }[]) =>
    items.map((item, i) => ({ key: String(i), label: item.label, onSelect: item.onSelect }));

  const pickers = [
    {
      key: "place",
      label: "Місце",
      icon: "folder" as IconName,
      value: filterPlace ?? "Усі",
      items: mkItems([
        { label: "Усі", onSelect: () => setFilterPlace(null) },
        { label: "GitHub", onSelect: () => setFilterPlace("GitHub") },
        { label: "База", onSelect: () => setFilterPlace("База") },
      ]),
      active: !!filterPlace,
    },
    {
      key: "kind",
      label: "Тип",
      icon: "tag" as IconName,
      value: filterKind ? (KIND_LABELS[filterKind] ?? filterKind) : "Усі",
      items: mkItems([
        { label: "Усі", onSelect: () => setFilterKind(null) },
        { label: "Факт", onSelect: () => setFilterKind("fact") },
        { label: "Процедура", onSelect: () => setFilterKind("procedure") },
        { label: "Нотатка", onSelect: () => setFilterKind("note") },
      ]),
      active: !!filterKind,
    },
    {
      key: "focus",
      label: "Фокус",
      icon: "star" as IconName,
      value: filterFocus === "focus" ? "Фокус" : filterFocus === "nofocus" ? "Без фокусу" : "Усі",
      items: mkItems([
        { label: "Усі", onSelect: () => setFilterFocus(null) },
        { label: "Фокус", onSelect: () => setFilterFocus("focus") },
        { label: "Без фокусу", onSelect: () => setFilterFocus("nofocus") },
      ]),
      active: !!filterFocus,
    },
    {
      key: "sort",
      label: "Сортування",
      icon: "sort" as IconName,
      value: SORT_OPTIONS.find((s) => s.key === sort)?.label ?? "Сортування",
      items: mkItems(SORT_OPTIONS.map((s) => ({ label: s.label, onSelect: () => setSort(s.key) }))),
      active: sort !== "updated_desc",
    },
  ];

  const chips = [];
  if (filterPlace)
    chips.push({
      key: "place",
      label: `Місце: ${filterPlace}`,
      action: "Прибрати місце",
      onClear: () => setFilterPlace(null),
    });
  if (filterKind)
    chips.push({
      key: "kind",
      label: `Тип: ${KIND_LABELS[filterKind] ?? filterKind}`,
      action: "Прибрати тип",
      onClear: () => setFilterKind(null),
    });
  if (filterFocus)
    chips.push({
      key: "focus",
      label: filterFocus === "focus" ? "Фокус" : "Без фокусу",
      action: "Прибрати фокус",
      onClear: () => setFilterFocus(null),
    });
  if (query)
    chips.push({
      key: "query",
      label: `Пошук: ${query}`,
      action: "Прибрати пошук",
      onClear: () => setQuery(""),
    });

  return (
    <div className="wb-page">
      <div className="wb-page-sticky">
        <CollectionToolbar
          query={query}
          onQueryChange={setQuery}
          searchLabel="Пошук записів"
          pickersBelow
          pickers={pickers}
          view={{ layout: "rows", columns: 2 }}
          onViewChange={() => {}}
          showViewSwitch={false}
          toggleAll={{ open: expandAll, onToggle: () => setExpandAll((v) => !v), what: "групи" }}
          add={{ label: "Новий запис", onClick: () => {} }}
          chips={chips}
          filtered={{ shown: filtered.length, total: records.length }}
          grouping={{
            value: grouping,
            options: GROUP_OPTIONS,
            onChange: setGrouping,
            label: "Групування",
          }}
        />
      </div>

      {filtered.length === 0 ? (
        <div className="empty-state">
          <p className="empty-state-text">Нічого не знайдено</p>
          <button
            className="wb-btn wb-btn-secondary"
            onClick={() => {
              setQuery("");
              setFilterPlace(null);
              setFilterKind(null);
              setFilterFocus(null);
            }}
          >
            Скинути
          </button>
        </div>
      ) : grouping === "none" ? (
        <div className="wb-menu-list">
          {filtered.map((record) => (
            <button
              key={record.id}
              type="button"
              className="wb-menu-item"
              onClick={() => setOpenId(record.id)}
            >
              <span className="wb-menu-item-text">
                <span className="wb-menu-item-label">{record.title}</span>
              </span>
            </button>
          ))}
        </div>
      ) : (
        <div className="wb-menu-list">
          {groups?.map((group, index) => (
            <CollapsibleSection
              key={`${group.name || index}-${expandAll}`}
              title={group.name || "—"}
              icon="folder"
              meta={group.items.length}
              defaultOpen={expandAll}
            >
              <div className="wb-menu-list">
                {group.items.map((record) => (
                  <button
                    key={record.id}
                    type="button"
                    className="wb-menu-item"
                    onClick={() => setOpenId(record.id)}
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

      {openId !== null && openRecord && (
        <MenuModal
          title={openRecord.title}
          onClose={() => setOpenId(null)}
          content={
            <>
              <div className="wb-tools-chips">
                <span className="wb-chip wb-chip-sm">
                  {KIND_LABELS[openRecord.kind] ?? openRecord.kind}
                </span>
                {openRecord.focus === 1 && <span className="wb-chip wb-chip-sm">Фокус</span>}
                {Object.entries(openRecord.labels).flatMap(([field, values]) =>
                  (values as string[]).map((value) => (
                    <span className="wb-chip wb-chip-sm" key={`${field}-${value}`}>
                      {field === "source" ? "Місце" : field}:{" "}
                      {field === "source"
                        ? value === "document"
                          ? "GitHub"
                          : value === "tree"
                            ? "База"
                            : value
                        : value}
                    </span>
                  )),
                )}
              </div>
              {openRecord.updated_at && (
                <p className="wb-text-muted wb-text-sm">
                  Оновлено: {new Date(openRecord.updated_at).toLocaleDateString("uk-UA")}
                </p>
              )}
              <div className="wb-tools-chips" style={{ marginTop: "1rem" }}>
                <button className="wb-btn wb-btn-primary" onClick={() => {}}>
                  Редагувати
                </button>
                <button className="wb-btn wb-btn-secondary" onClick={() => setOpenId(null)}>
                  Закрити
                </button>
              </div>
            </>
          }
        />
      )}
    </div>
  );
}
