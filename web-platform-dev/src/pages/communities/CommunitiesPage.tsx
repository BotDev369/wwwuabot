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
import { SCREENS } from "@wwwuabot/shared/screens";
import { MENU_LABEL, useScreenChrome } from "@wwwuabot/ui/nav";
import { useMenuOpen } from "@/layout/menu-open";
import { rememberTenantSelection } from "@/layout/tenant-selection";
import { useScreens } from "@/layout/useScreens";
import type { CatalogCommunity } from "@/shared/api/communities.api";
import labels from "./communities-labels.json";
import { useCommunities, type CommunitiesLabels } from "./useCommunities";

const TEXTS: CommunitiesLabels = labels;

type PriceFilter = "all" | "free" | "paid";
type TypeFilter = "all" | "open" | "request";
type SortOrder = "people" | "name";

/** Куди веде вхід у спільноту: її перший екран із реєстру, а не каталог. */
const HOME_PATH =
  SCREENS.filter((screen) => screen.inMenu && screen.path && screen.path !== "/").sort(
    (left, right) => left.sort - right.sort,
  )[0]?.path ?? "/";

/** Люди як у Skool: до тисячі — число, далі — «31,6 тис.». */
function peopleLabel(count: number): string {
  if (count < 1000) return String(count);
  const thousands = Math.round(count / 100) / 10;
  const pretty = Number.isInteger(thousands)
    ? String(thousands)
    : thousands.toFixed(1).replace(".", ",");
  return `${pretty} ${labels.thousands}`;
}

/** Ціна в гривнях за місяць; `0` — безкоштовно (так само, як у Skool). */
function priceLabel(cents: number): string {
  if (cents <= 0) return labels.free;
  const hryvnia = cents / 100;
  const pretty = Number.isInteger(hryvnia) ? String(hryvnia) : hryvnia.toFixed(2);
  return labels.perMonth.replace("{price}", pretty);
}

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
  const screens = useScreens();
  const catalog = useCommunities(TEXTS);
  const [query, setQuery] = useState("");
  const [tag, setTag] = useState<string | null>(null);
  const [price, setPrice] = useState<PriceFilter>("all");
  const [type, setType] = useState<TypeFilter>("all");
  const [sort, setSort] = useState<SortOrder>("people");
  const [filtersOpen, setFiltersOpen] = useState(false);

  const tags = useMemo(() => catalogTags(catalog.communities), [catalog.communities]);

  /** Вхід: вибір спільноти запам'ятовується, дерево перечитується, далі її дім. */
  const open = (key: string): void => {
    rememberTenantSelection(key);
    screens.reload?.();
    navigate(HOME_PATH);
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
    <div className={`wb-page wb-disc${embedded ? "" : " wb-page-scroll"}`}>
      <header className="wb-disc-head">
        <h1 className="wb-disc-title">{labels.title}</h1>
        <p className="wb-disc-create">{labels.createLink}</p>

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
                <span className={community.price > 0 ? "wb-disc-price" : "wb-disc-meta-item"}>
                  {priceLabel(community.price)}
                </span>
              </span>
            </span>
          </button>
        ))}
      </div>
    </div>
  );

  if (!embedded) return page;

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
        <span className="wb-disc-bar-logo">{labels.brand}</span>
      </header>
      {page}
    </>
  );
}
