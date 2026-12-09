/**
 * «Документація» — читання бази знань з адмінки.
 * Ліворуч реєстр документів із кодами, праворуч тіло розділу; пошук іде в базу,
 * тож знаходить і те, чого немає в заголовках.
 *
 * @module web-admin-dev/src/pages/docs/DocsPage
 */

import { Icon } from "@wwwuabot/shared";
import { PageTopbar } from "../../layout/PageTopbar";
import { useKbDocs } from "./useKbDocs";
import labels from "./docs-labels.json";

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
    section,
    sectionStatus,
    sectionError,
  } = useKbDocs();

  const searchingNow = query.trim().length >= 2;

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
              docs.map((doc) => (
                <section key={doc.id} className="kb-doc">
                  <p className="kb-domain">
                    {doc.domain}
                    {doc.status === "local" && (
                      <span className="kb-doc-tag">{labels.localDoc}</span>
                    )}
                  </p>
                  <h2 className="kb-doc-title">{doc.title}</h2>
                  <div className="kb-code-list">
                    {doc.sections.map((item) => (
                      <button
                        key={item.code}
                        className={openCode === item.code ? "kb-code kb-code--active" : "kb-code"}
                        onClick={() => void open(item.code)}
                      >
                        <span className="kb-code-tag">{item.code}</span>
                        <span className="kb-code-title">{item.title}</span>
                      </button>
                    ))}
                  </div>
                </section>
              ))
            )}
          </aside>

          <section className="kb-reader">
            {sectionStatus === "idle" && section ? (
              <>
                <div className="kb-reader-head">
                  <h2 className="kb-reader-title">{section.title}</h2>
                  <span className="kb-reader-meta">
                    {section.code} · {section.domain} · {section.doc_title}
                  </span>
                </div>
                <pre className="kb-body">{section.body}</pre>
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
              </>
            ) : sectionStatus === "loading" ? (
              <p className="kb-empty">{labels.loading}</p>
            ) : sectionStatus === "error" ? (
              <p className="kb-error">
                {labels.openFailed}: {sectionError}
              </p>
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
