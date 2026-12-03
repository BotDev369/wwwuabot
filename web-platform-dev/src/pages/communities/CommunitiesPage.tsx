/**
 * Вітрина спільнот, як у Skool (`docs/COMMUNITIES.md`): смуга з меню й назвою,
 * «Відкрийте спільноти / або створіть власну», пошук, теги-чіпи з круглою
 * кнопкою фільтрів, далі картки: обкладинка, знак, назва, опис і рядок
 * «люди · ціна». Кнопок на картці немає: дотик по всій картці й є вхід.
 * Стоїть і на `/communities`, і під обкладинкою головної (`embedded`).
 * @module web-platform-dev/src/pages/communities/CommunitiesPage
 */

import { useMemo, useState, type ReactElement } from "react";
import { useNavigate } from "react-router-dom";
import { Icon } from "@wwwuabot/shared";
import { MENU_LABEL, useScreenChrome } from "@wwwuabot/ui/nav";
import { useMenuOpen } from "@/layout/menu-open";
import type { CatalogCommunity } from "@/shared/api/communities.api";
import { peopleLabel, priceLabel, ratingLine } from "./community-format";
import labels from "./communities-labels.json";
import { useCommunities, type CommunitiesLabels } from "./useCommunities";

const TEXTS: CommunitiesLabels = labels;

type PriceFilter = "all" | "free" | "paid";
type TypeFilter = "all" | "open" | "request";
type SortOrder = "people" | "name";

/** Теги вітрини: фічі спільнот, найчастіші — першими. */
function catalogTags(communities: readonly CatalogCommunity[]): string[] {
  const counts = new Map<string, number>();
  for (const community of communities) {
    for (const feature of community.features) {
      counts.set(feature, (counts.get(feature) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0]))
    .slice(0, 8)
    .map(([tag]) => tag);
}

export interface CommunitiesPageProps {
  /**
   * Стоїть під обкладинкою на головній: тоді сторінка не має власної прокрутки
   * й не повторює назву продукту — її вже сказала обкладинка.
   */
  embedded?: boolean;
}

export function CommunitiesPage({ embedded = false }: CommunitiesPageProps = {}): ReactElement {
  useScreenChrome({ title: labels.title });
  const navigate = useNavigate();
  const openMenu = useMenuOpen();
  const catalog = useCommunities(TEXTS);
  const [query, setQuery] = useState("");
  const [tag, setTag] = useState<string | null>(null);
  const [price, setPrice] = useState<PriceFilter>("all");
  const [type, setType] = useState<TypeFilter>("all");
  const [sort, setSort] = useState<SortOrder>("people");
  const [filtersOpen, setFiltersOpen] = useState(false);

  const tags = useMemo(() => catalogTags(catalog.communities), [catalog.communities]);

  /**
   * Дотик по картці відкриває головну спільноти за її адресою — саму спільноту,
   * а не каталог. Вибір сесії тут не ставимо: глянути спільноту можна, ще не
   * входячи; вступ із головної ставить вибір і веде в дім спільноти.
   */
  const open = (key: string): void => {
    navigate(`/c/${encodeURIComponent(key)}`);
  };

  /** Дотик по картці: уже член — заходимо; відкрита — вступаємо й заходимо. */
  const onCard = async (community: CatalogCommunity): Promise<void> => {
    if (community.member) {
      open(community.key);
      return;
    }
    const status = await catalog.join(community);
    if (status === "member") open(community.key);
  };

  const needle = query.trim().toLowerCase();
  const visible = catalog.communities
    .filter((community) => {
      if (tag && !community.features.includes(tag)) return false;
      if (price === "free" && community.price > 0) return false;
      if (price === "paid" && community.price <= 0) return false;
      if (type !== "all" && community.mode !== type) return false;
      if (!needle) return true;
      return [community.name, community.description, ...community.features]
        .join(" ")
        .toLowerCase()
        .includes(needle);
    })
    .sort((left, right) =>
      sort === "name" ? left.name.localeCompare(right.name) : right.members - left.members,
    );

  const page = (
    <div className={`wb-page wb-disc${embedded ? " is-embedded" : " wb-page-scroll"}`}>
      <div className="wb-disc-inner">
        <header className="wb-disc-head">
          <h1 className="wb-disc-title">{labels.title}</h1>
          <p className="wb-disc-create">
            <span className="wb-disc-create-prefix">{labels.createPrefix} </span>
            <span className="wb-disc-create-link">{labels.createLink}</span>
          </p>

          <label className="wb-disc-search">
            <Icon name="search" size={20} />
            <input
              className="wb-disc-search-input"
              type="search"
              value={query}
              placeholder={labels.searchPlaceholder}
              aria-label={labels.searchLabel}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>

          <div className="wb-disc-chips" role="group" aria-label={labels.tagsLabel}>
            {/* Чіпи прокручуються самі, а кнопка фільтрів стоїть на місці — як у Skool. */}
            <div className="wb-disc-chips-scroll">
              <button
                type="button"
                className={`wb-disc-chip${tag === null ? " is-active" : ""}`}
                aria-pressed={tag === null}
                onClick={() => setTag(null)}
              >
                {labels.chipAll}
              </button>
              {tags.map((item) => (
                <button
                  key={item}
                  type="button"
                  className={`wb-disc-chip${tag === item ? " is-active" : ""}`}
                  aria-pressed={tag === item}
                  onClick={() => setTag(tag === item ? null : item)}
                >
                  {item}
                </button>
              ))}
            </div>
            <button
              type="button"
              className={`wb-disc-filter-btn${filtersOpen ? " is-active" : ""}`}
              aria-label={labels.filtersOpen}
              aria-expanded={filtersOpen}
              onClick={() => setFiltersOpen((open) => !open)}
            >
              <Icon name="filter" size={18} />
            </button>
          </div>

          {filtersOpen && (
            <div className="wb-disc-filters">
              <fieldset className="wb-disc-filter">
                <legend className="wb-disc-filter-title">{labels.priceTitle}</legend>
                {(
                  [
                    ["all", labels.priceAll],
                    ["free", labels.priceFree],
                    ["paid", labels.pricePaid],
                  ] as const
                ).map(([key, text]) => (
                  <label key={key} className="wb-disc-option">
                    <input
                      type="radio"
                      name="price"
                      checked={price === key}
                      onChange={() => setPrice(key)}
                    />
                    {text}
                  </label>
                ))}
              </fieldset>

              <fieldset className="wb-disc-filter">
                <legend className="wb-disc-filter-title">{labels.typeTitle}</legend>
                {(
                  [
                    ["all", labels.typeAll],
                    ["open", labels.typeOpen],
                    ["request", labels.typeRequest],
                  ] as const
                ).map(([key, text]) => (
                  <label key={key} className="wb-disc-option">
                    <input
                      type="radio"
                      name="type"
                      checked={type === key}
                      onChange={() => setType(key)}
                    />
                    {text}
                  </label>
                ))}
              </fieldset>

              <fieldset className="wb-disc-filter">
                <legend className="wb-disc-filter-title">{labels.sortTitle}</legend>
                {(
                  [
                    ["people", labels.sortPeople],
                    ["name", labels.sortName],
                  ] as const
                ).map(([key, text]) => (
                  <label key={key} className="wb-disc-option">
                    <input
                      type="radio"
                      name="sort"
                      checked={sort === key}
                      onChange={() => setSort(key)}
                    />
                    {text}
                  </label>
                ))}
              </fieldset>

              <button
                type="button"
                className="wb-btn wb-btn-secondary"
                onClick={() => setFiltersOpen(false)}
              >
                {labels.close}
              </button>
            </div>
          )}
        </header>

        {catalog.notice && (
          <p className={catalog.notice.tone === "failed" ? "wb-text-red" : "wb-disc-notice"}>
            {catalog.notice.text}
          </p>
        )}

        {catalog.status === "loading" && <p className="wb-text-muted">{labels.loading}</p>}

        {catalog.status === "failed" && (
          <div className="wb-empty">
            <span className="wb-empty-icon">
              <Icon name="warning" size={32} />
            </span>
            <p className="wb-text-red">{labels.failed}</p>
            <button type="button" className="wb-btn wb-btn-secondary" onClick={catalog.retry}>
              {labels.retry}
            </button>
          </div>
        )}

        {catalog.status === "ready" && catalog.communities.length === 0 && (
          <p className="wb-text-muted">{labels.empty}</p>
        )}

        {catalog.status === "ready" && catalog.communities.length > 0 && visible.length === 0 && (
          <p className="wb-text-muted">{labels.nothingFound}</p>
        )}

        <div className="wb-disc-list">
          {visible.map((community) => (
            <button
              key={community.key}
              type="button"
              className="wb-disc-card"
              disabled={catalog.busyKey === community.key}
              onClick={() => void onCard(community)}
            >
              <span className="wb-disc-cover">
                {community.cover ? (
                  <img className="wb-disc-cover-img" src={community.cover} alt="" loading="lazy" />
                ) : (
                  <span className="wb-disc-cover-fallback" aria-hidden="true">
                    {community.name.slice(0, 1)}
                  </span>
                )}
              </span>

              {/* Тіло картки як на Skool: назва й один сірий рядок, без аватара
                і без опису — опис живе на сторінці спільноти. */}
              {/* Тіло картки як на Skool: аватар 40 ліворуч від назви на широкому
                екрані, праворуч — один сірий рядок із людьми, зірками й ціною. */}
              <span className="wb-disc-info">
                <span className="wb-disc-ident">
                  <span className="wb-disc-avatar" aria-hidden="true">
                    {community.cover ? (
                      <img className="wb-disc-avatar-img" src={community.cover} alt="" />
                    ) : (
                      community.name.slice(0, 1)
                    )}
                  </span>
                  <span className="wb-disc-name">{community.name}</span>
                </span>

                {community.description ? (
                  <span className="wb-disc-desc">{community.description}</span>
                ) : null}

                <span className="wb-disc-meta">
                  <span className="wb-disc-meta-item">
                    <Icon name="user" size={16} />
                    {peopleLabel(community.members)}
                  </span>
                  {community.reviews > 0 && (
                    <span
                      className="wb-disc-meta-item wb-disc-rating"
                      aria-label={labels.ratingLabel
                        .replace("{rating}", ratingLine(community.rating, community.reviews))
                        .replace("{count}", String(community.reviews))}
                    >
                      <Icon name="star" size={16} className="wb-disc-star" />
                      {ratingLine(community.rating, community.reviews)}
                    </span>
                  )}
                  <span className={community.price > 0 ? "wb-disc-price" : "wb-disc-meta-item"}>
                    {priceLabel(community.price)}
                  </span>
                </span>
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );

  // Під обкладинкою головної вітрина не має власної верхньої смуги Skool:
  // її роль грає липка смуга каталогу з гамбургером.
  if (embedded)
    return (
      <>
        <header className="wb-disc-bar">
          <button
            type="button"
            className="wb-disc-bar-menu"
            aria-label={MENU_LABEL}
            onClick={() => openMenu?.()}
          >
            <Icon name="menu" size={22} />
          </button>
          <span className="wb-disc-bar-mark">ПАЛЯНИЦЯ</span>
          <span className="wb-disc-bar-login">{labels.loginAction}</span>
        </header>
        {page}
      </>
    );

  // Смуга головної як у Skool: біла, 64 px, зі знаком продукту й тим самим
  // контейнером, що й вітрина, — вона липка від самого верху екрана.
  return (
    <>
      <header className="wb-disc-top">
        <span className="wb-disc-top-inner">
          <button
            type="button"
            className="wb-disc-top-menu"
            aria-label={MENU_LABEL}
            onClick={() => openMenu?.()}
          >
            <Icon name="menu" size={22} />
          </button>
          <span className="wb-disc-top-mark">ПАЛЯНИЦЯ</span>
        </span>
      </header>
      {page}
    </>
  );
}
