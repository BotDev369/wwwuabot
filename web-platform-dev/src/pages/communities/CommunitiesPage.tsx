/**
 * Каталог спільнот (`docs/COMMUNITIES.md`, P4–P5): обкладинка, назва, опис,
 * ціна й люди. Пошук і фільтр — у пам'яті екрана: список уже приїхав одним
 * запитом, тож другий похід за тим самим був би зайвою мережею.
 *
 * @module web-platform-dev/src/pages/communities/CommunitiesPage
 */

import { useState, type ReactElement } from "react";
import { useNavigate } from "react-router-dom";
import { Icon } from "@wwwuabot/shared";
import { useDialog } from "@wwwuabot/ui/dialog";
import { useScreenChrome } from "@wwwuabot/ui/nav";
import { rememberTenantSelection } from "@/layout/tenant-selection";
import { useScreens } from "@/layout/useScreens";
import labels from "./communities-labels.json";
import { useCommunities, type CommunitiesLabels } from "./useCommunities";

const TEXTS: CommunitiesLabels = labels;

/** Фільтр ціни: одна вісь, як у каталозі Skool. */
type PriceFilter = "all" | "free" | "paid";

const FILTERS: readonly { key: PriceFilter; label: string }[] = [
  { key: "all", label: labels.filterAll },
  { key: "free", label: labels.filterFree },
  { key: "paid", label: labels.filterPaid },
];

/** Скільком людям — стільки й слово: 1 людина, 2 людини, 5 людей. */
function membersLabel(count: number): string {
  const ten = count % 10;
  const hundred = count % 100;
  if (ten === 1 && hundred !== 11) return labels.membersOne.replace("{count}", String(count));
  if (ten >= 2 && ten <= 4 && (hundred < 12 || hundred > 14)) {
    return labels.membersFew.replace("{count}", String(count));
  }
  return labels.membersMany.replace("{count}", String(count));
}

/** Ціна в гривнях за місяць; `0` — безкоштовно (так само, як у Skool). */
function priceLabel(cents: number): string {
  if (cents <= 0) return labels.free;
  const hryvnia = cents / 100;
  const pretty = Number.isInteger(hryvnia) ? String(hryvnia) : hryvnia.toFixed(2);
  return labels.perMonth.replace("{price}", pretty);
}

export function CommunitiesPage(): ReactElement {
  useScreenChrome({ title: labels.title });
  const dialog = useDialog();
  const navigate = useNavigate();
  const screens = useScreens();
  const catalog = useCommunities(TEXTS);
  // «Скопійовано» належить конкретному лінку: новий лінк — новий стан, без
  // ефекту, який смикає state після рендера.
  const [copiedLink, setCopiedLink] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [price, setPrice] = useState<PriceFilter>("all");

  /**
   * Відкрити спільноту: вибір запам'ятовується, дерево екранів перечитується
   * вже з її заголовком, а людина йде на головну — це й є дім спільноти.
   */
  const onOpen = (key: string): void => {
    rememberTenantSelection(key);
    screens.reload?.();
    navigate("/");
  };

  const onCopy = async (link: string): Promise<void> => {
    try {
      await navigator.clipboard.writeText(link);
      setCopiedLink(link);
    } catch {
      // Буфер недоступний — посилання вже виділене при фокусі, людина скопіює сама.
      setCopiedLink(null);
    }
  };

  const nameOf = (key: string): string =>
    catalog.communities.find((item) => item.key === key)?.name ?? key;

  const onLeave = async (key: string): Promise<void> => {
    const ok = await dialog.confirm(labels.leaveConfirm.replace("{name}", nameOf(key)), {
      tone: "danger",
      confirmText: labels.leave,
    });
    if (!ok) return;
    const community = catalog.communities.find((item) => item.key === key);
    if (community) await catalog.leave(community);
  };

  const needle = query.trim().toLowerCase();
  const visible = catalog.communities.filter((community) => {
    const byPrice =
      price === "all" || (price === "free" ? community.price <= 0 : community.price > 0);
    if (!byPrice) return false;
    if (!needle) return true;
    return [community.name, community.description, ...community.features]
      .join(" ")
      .toLowerCase()
      .includes(needle);
  });

  return (
    <div className="wb-page wb-page-scroll wb-disc">
      <header className="wb-disc-head">
        <h1 className="wb-disc-title">{labels.title}</h1>
        <p className="wb-disc-lead">{labels.lead}</p>

        <label className="wb-disc-search">
          <Icon name="search" size={18} />
          <input
            className="wb-disc-search-input"
            type="search"
            value={query}
            placeholder={labels.searchPlaceholder}
            aria-label={labels.searchPlaceholder}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>

        <div className="wb-disc-chips" role="group" aria-label={labels.filtersLabel}>
          {FILTERS.map((filter) => (
            <button
              key={filter.key}
              type="button"
              className={`wb-disc-chip${price === filter.key ? " is-active" : ""}`}
              aria-pressed={price === filter.key}
              onClick={() => setPrice(filter.key)}
            >
              {filter.label}
            </button>
          ))}
        </div>
      </header>

      {catalog.status === "loading" && (
        <div className="wb-empty">
          <p className="wb-text-muted">{labels.loading}</p>
        </div>
      )}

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
        <div className="wb-empty">
          <p className="wb-text-muted">{labels.empty}</p>
        </div>
      )}

      {catalog.status === "ready" && catalog.communities.length > 0 && visible.length === 0 && (
        <div className="wb-empty">
          <p className="wb-text-muted">{labels.nothingFound}</p>
        </div>
      )}

      {catalog.notice && (
        <p className={catalog.notice.tone === "failed" ? "wb-text-red" : "wb-text-muted"}>
          {catalog.notice.text}
        </p>
      )}

      <div className="wb-disc-list">
        {visible.map((community) => {
          const busy = catalog.busyKey === community.key;
          const link = catalog.invite?.key === community.key ? catalog.invite.deepLink : null;

          return (
            <article key={community.key} className="wb-disc-card">
              <div className="wb-disc-cover">
                {community.cover ? (
                  <img className="wb-disc-cover-img" src={community.cover} alt="" loading="lazy" />
                ) : (
                  <span className="wb-disc-cover-fallback" aria-hidden="true">
                    {community.name.slice(0, 1)}
                  </span>
                )}
                <span className="wb-disc-badge">
                  {community.mode === "open" ? labels.badgeOpen : labels.badgeRequest}
                </span>
              </div>

              <div className="wb-disc-body">
                <h2 className="wb-disc-name">{community.name}</h2>
                <p className="wb-disc-desc">{community.description || labels.noDescription}</p>

                <div className="wb-disc-meta">
                  <span className="wb-disc-meta-item">
                    <Icon name="users" size={16} />
                    {membersLabel(community.members)}
                  </span>
                  <span className={community.price > 0 ? "wb-disc-price" : "wb-disc-meta-item"}>
                    {priceLabel(community.price)}
                  </span>
                </div>

                {community.features.length > 0 && (
                  <div className="wb-disc-tags">
                    {community.features.slice(0, 3).map((feature) => (
                      <span key={feature} className="wb-disc-tag">
                        {feature}
                      </span>
                    ))}
                  </div>
                )}

                {community.member ? (
                  <>
                    <p className="wb-disc-desc">{labels.member}</p>
                    <p className="wb-text-muted">
                      {community.invited > 0
                        ? labels.invitedSome.replace("{count}", String(community.invited))
                        : labels.invitedNone}
                    </p>

                    {link ? (
                      <div className="wb-field">
                        <p className="wb-label">{labels.inviteHint}</p>
                        <input
                          className="wb-input"
                          readOnly
                          value={link}
                          onFocus={(event) => event.currentTarget.select()}
                        />
                        <button
                          type="button"
                          className="wb-btn wb-btn-secondary"
                          onClick={() => void onCopy(link)}
                        >
                          {copiedLink === link ? labels.inviteCopied : labels.inviteCopy}
                        </button>
                      </div>
                    ) : null}

                    <div className="wb-disc-actions">
                      <button
                        type="button"
                        className="wb-btn wb-btn-primary"
                        onClick={() => onOpen(community.key)}
                      >
                        {labels.open}
                      </button>
                      <button
                        type="button"
                        className="wb-btn wb-btn-secondary"
                        disabled={busy}
                        onClick={() => void catalog.requestInvite(community)}
                      >
                        {labels.invite}
                      </button>
                      <button
                        type="button"
                        className="wb-btn wb-btn-secondary"
                        disabled={busy}
                        onClick={() => void onLeave(community.key)}
                      >
                        {busy ? labels.leaving : labels.leave}
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="wb-disc-actions">
                    <button
                      type="button"
                      className="wb-btn wb-btn-primary"
                      disabled={busy}
                      onClick={() => void catalog.join(community)}
                    >
                      {community.mode === "open" ? labels.join : labels.request}
                    </button>
                  </div>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
