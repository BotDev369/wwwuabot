/**
 * «Документація» — читання бази знань з адмінки.
 * Ліворуч дерево: тема → документ → розділ; фільтри за темою й джерелом.
 * Праворуч тіло розділу з крихтами й переходами по документу. Пошук іде в базу,
 * тож знаходить і те, чого немає в заголовках.
 *
 * @module web-admin-dev/src/pages/docs/DocsPage
 */

import { useMemo, useState } from "react";
import { Icon } from "@wwwuabot/shared";
import { PageTopbar } from "../../layout/PageTopbar";
import { useKbDocs } from "./useKbDocs";
import type { KbDoc } from "../../shared/api/kb.api";
import { KbBody } from "./KbBody";
import labels from "./docs-labels.json";

const DOMAIN_NAMES: Record<string, string> = labels.domains;

function domainName(domain: string): string {
  return DOMAIN_NAMES[domain] ?? domain;
}

/** «Правила · RULE», але «API»: код не дублюємо, коли він і є назвою. */
function domainCaption(domain: string): string {
  const name = domainName(domain);
  return name === domain ? name : `${name} · ${domain}`;
}

/** Де відкритий розділ у своєму документі — для «попередній / наступний». */
function readingAt(docs: KbDoc[], code: string) {
  for (const doc of docs) {
    const at = doc.sections.findIndex((item) => item.code === code);
    if (at < 0) continue;
    return {
      at,
      total: doc.sections.length,
      prev: doc.sections[at - 1]?.code ?? null,
      next: doc.sections[at + 1]?.code ?? null,
    };
  }
  return null;
}

/** Один ключ у списку: був — прибрати, не було — додати. */
function toggleKey(list: string[], key: string): string[] {
  return list.includes(key) ? list.filter((item) => item !== key) : [...list, key];
}

export function DocsPage() {
  const {
    docs,
    status,
    error,
    load,
    query,
    setQuery,
    results,
    searching,
    searchError,
    openCode,
    open,
    close,
    section,
    sectionStatus,
    sectionError,
  } = useKbDocs();

  const [domain, setDomain] = useState("");
  const [source, setSource] = useState("");
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const [expanded, setExpanded] = useState<string[]>([]);

  const domains = useMemo(() => {
    const counts = new Map<string, number>();
    for (const doc of docs) counts.set(doc.domain, (counts.get(doc.domain) ?? 0) + 1);
    return [...counts.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [docs]);

  const groups = useMemo(() => {
    const map = new Map<string, typeof docs>();
    for (const doc of docs) {
      if (domain && doc.domain !== domain) continue;
      if (source && doc.status !== source) continue;
      const list = map.get(doc.domain) ?? [];
      list.push(doc);
      map.set(doc.domain, list);
    }
    return [...map.entries()].map(([name, list]) => ({ name, docs: list }));
  }, [docs, domain, source]);

  const shown = groups.reduce((sum, group) => sum + group.docs.length, 0);
  const filtered = domain !== "" || source !== "";

  const reading = openCode ? readingAt(docs, openCode) : null;

  const searchingNow = query.trim().length >= 2;
  const readerOpen = sectionStatus !== "idle" || section !== null;

  return (
    <>
      <PageTopbar>
        <div className="wb-topbar-left">
          <h1 className="wb-topbar-title">{labels.title}</h1>
          {docs.length > 0 && <span className="wb-count">{docs.length}</span>}
        </div>
        <div className="wb-topbar-right">
          <input
            type="text"
            className="wb-input wb-search"
            placeholder={labels.searchPlaceholder}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </PageTopbar>

      <div className="wb-page-body">
        <div className="kb-layout">
          <aside className="kb-side">
            <p className="kb-hint">{labels.hint}</p>

            {status === "loading" ? (
              <p className="kb-empty">{labels.loading}</p>
            ) : status === "error" ? (
              <div className="kb-empty">
                <p className="kb-error">
                  {labels.loadFailed}: {error}
                </p>
                <button className="wb-btn wb-btn-secondary" onClick={() => void load()}>
                  {labels.retry}
                </button>
              </div>
            ) : searchingNow ? (
              <div className="kb-results">
                {searching ? (
                  <p className="kb-empty">{labels.searching}</p>
                ) : results.length === 0 ? (
                  <p className="kb-empty">{searchError || labels.searchEmpty}</p>
                ) : (
                  results.map((row) => (
                    <button
                      key={row.code}
                      className={
                        openCode === row.code ? "kb-result kb-result--active" : "kb-result"
                      }
                      onClick={() => void open(row.code)}
                    >
                      <span className="kb-result-head">
                        <span className="kb-code-tag">{row.code}</span>
                        <span>{row.title}</span>
                      </span>
                      {row.snippet && <span className="kb-result-snippet">{row.snippet}</span>}
                    </button>
                  ))
                )}
              </div>
            ) : docs.length === 0 ? (
              <p className="kb-empty">{labels.empty}</p>
            ) : (
              <>
                <div className="kb-filters">
                  <select
                    className="wb-select kb-filter"
                    aria-label={labels.filterDomain}
                    value={domain}
                    onChange={(e) => setDomain(e.target.value)}
                  >
                    <option value="">{labels.allDomains}</option>
                    {domains.map(([name, count]) => (
                      <option key={name} value={name}>
                        {domainCaption(name)} ({count})
                      </option>
                    ))}
                  </select>
                  <select
                    className="wb-select kb-filter"
                    aria-label={labels.filterSource}
                    value={source}
                    onChange={(e) => setSource(e.target.value)}
                  >
                    <option value="">{labels.allSources}</option>
                    <option value="local">{labels.localOnly}</option>
                    <option value="active">{labels.fileDoc}</option>
                  </select>
                </div>

                {filtered && (
                  <p className="kb-hint">
                    {shown} / {docs.length}
                  </p>
                )}

                {groups.length === 0 ? (
                  <p className="kb-empty">{labels.noMatches}</p>
                ) : (
                  groups.map((group) => {
                    const isCollapsed = collapsed.includes(group.name);
                    return (
                      <section key={group.name} className="kb-group">
                        <button
                          className="kb-group-head"
                          aria-expanded={!isCollapsed}
                          onClick={() => setCollapsed(toggleKey(collapsed, group.name))}
                        >
                          <Icon name={isCollapsed ? "chevron-right" : "chevron-down"} size={14} />
                          <span className="kb-group-name">{domainName(group.name)}</span>
                          {group.name !== domainName(group.name) && (
                            <span className="kb-domain-code">{group.name}</span>
                          )}
                          <span className="kb-group-count">{group.docs.length}</span>
                        </button>

                        {!isCollapsed && (
                          <div className="kb-group-body">
                            {group.docs.map((doc) => {
                              const isOpen =
                                expanded.includes(doc.id) ||
                                doc.sections.some((item) => item.code === openCode);
                              return (
                                <div key={doc.id} className="kb-doc">
                                  <button
                                    className="kb-doc-toggle"
                                    aria-expanded={isOpen}
                                    onClick={() => setExpanded(toggleKey(expanded, doc.id))}
                                  >
                                    <Icon
                                      name={isOpen ? "chevron-down" : "chevron-right"}
                                      size={14}
                                    />
                                    <span className="kb-doc-title">{doc.title}</span>
                                    {doc.status === "local" && (
                                      <span className="kb-doc-tag">{labels.localDoc}</span>
                                    )}
                                    <span className="kb-doc-count">{doc.sections.length}</span>
                                  </button>

                                  {isOpen && (
                                    <div className="kb-code-list">
                                      {doc.sections.map((item) => (
                                        <button
                                          key={item.code}
                                          className={
                                            openCode === item.code
                                              ? "kb-code kb-code--active"
                                              : "kb-code"
                                          }
                                          onClick={() => void open(item.code)}
                                        >
                                          <span className="kb-code-tag">{item.code}</span>
                                          <span className="kb-code-title">{item.title}</span>
                                        </button>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </section>
                    );
                  })
                )}
              </>
            )}
          </aside>

          <section className={readerOpen ? "kb-reader kb-reader--open" : "kb-reader"}>
            {sectionStatus === "idle" && section ? (
              <>
                <div className="kb-reader-head">
                  <div className="kb-reader-info">
                    <p className="kb-crumbs">
                      {domainName(section.domain)} / {section.doc_title} / {section.code}
                    </p>
                    <h2 className="kb-reader-title">{section.title}</h2>
                  </div>
                  <button
                    className="kb-reader-close"
                    onClick={close}
                    aria-label={labels.close}
                    title={labels.close}
                  >
                    <Icon name="close" />
                  </button>
                </div>
                <KbBody text={section.body} />
                {section.links.length > 0 && (
                  <div className="kb-links">
                    <span className="kb-reader-meta">{labels.linked}</span>
                    {section.links.map((code) => (
                      <button key={code} className="kb-link" onClick={() => void open(code)}>
                        {code}
                      </button>
                    ))}
                  </div>
                )}
                {reading && reading.total > 1 && (
                  <div className="kb-pager">
                    <button
                      className="wb-btn wb-btn-secondary"
                      disabled={reading.prev === null}
                      onClick={() => reading.prev !== null && void open(reading.prev)}
                    >
                      <Icon name="arrow-left" size={14} />
                      {labels.prev}
                    </button>
                    <span className="kb-reader-meta">
                      {reading.at + 1} / {reading.total}
                    </span>
                    <button
                      className="wb-btn wb-btn-secondary"
                      disabled={reading.next === null}
                      onClick={() => reading.next !== null && void open(reading.next)}
                    >
                      {labels.next}
                      <Icon name="chevron-right" size={14} />
                    </button>
                  </div>
                )}
              </>
            ) : sectionStatus === "loading" ? (
              <p className="kb-empty">{labels.loading}</p>
            ) : sectionStatus === "error" ? (
              <div className="kb-reader-head">
                <p className="kb-error">
                  {labels.openFailed}: {sectionError}
                </p>
                <button
                  className="kb-reader-close"
                  onClick={close}
                  aria-label={labels.close}
                  title={labels.close}
                >
                  <Icon name="close" />
                </button>
              </div>
            ) : (
              <div className="kb-placeholder">
                <Icon name="book" />
                <p className="kb-empty">{labels.pickSection}</p>
              </div>
            )}
          </section>
        </div>
      </div>
    </>
  );
}
