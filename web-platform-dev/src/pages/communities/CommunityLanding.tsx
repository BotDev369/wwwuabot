/**
 * Головна спільноти з розкладкою Skool (`docs/COMMUNITIES.md`, P7): смуга з
 * поверненням, назва, зірки, обкладинка, факти, кнопка входу, опис, відгуки.
 * Живе на `/c/<key>`; каталог — на головній платформи й окремим екраном.
 *
 * @module web-platform-dev/src/pages/communities/CommunityLanding
 */

import { useState, type ReactElement } from "react";
import { useNavigate } from "react-router-dom";
import { Icon } from "@wwwuabot/shared";
import { useScreenChrome } from "@wwwuabot/ui/nav";
import { rememberTenantSelection } from "@/layout/tenant-selection";
import { useScreens } from "@/layout/useScreens";
import labels from "./community-labels.json";
import { ReviewCard, ReviewForm, Stars } from "./CommunityReviews";
import { peopleLabel, priceLabel, ratingValue } from "./community-format";
import { useCommunityLanding } from "./useCommunityLanding";

export interface CommunityLandingProps {
  /** Ключ спільноти, обраної в каталозі. */
  communityKey: string;
}

const FAVORITES_KEY = "wb.platform.community-favorites";

/** Обране — лише на цьому пристрої: смайлик-серце в Skool теж не обіцяє сервера. */
function readFavorite(key: string): boolean {
  try {
    return (localStorage.getItem(FAVORITES_KEY) ?? "").split(",").includes(key);
  } catch {
    return false;
  }
}

function writeFavorite(key: string, on: boolean): void {
  try {
    const keys = new Set((localStorage.getItem(FAVORITES_KEY) ?? "").split(","));
    if (on) keys.add(key);
    else keys.delete(key);
    localStorage.setItem(FAVORITES_KEY, [...keys].filter(Boolean).join(","));
  } catch {
    // Сховище недоступне — серце живе до перезавантаження.
  }
}

export function CommunityLanding({ communityKey }: CommunityLandingProps): ReactElement {
  const navigate = useNavigate();
  const screens = useScreens();
  const state = useCommunityLanding(communityKey);
  const [joining, setJoining] = useState(false);
  const [notice, setNotice] = useState("");
  const [liked, setLiked] = useState(() => readFavorite(communityKey));
  const [sort, setSort] = useState<"new" | "top">("new");

  useScreenChrome({ title: state.community?.name ?? labels.fallbackTitle });

  const community = state.community;

  /** Дім спільноти: без вибору сесії `/day` показав би не її, тому вибір ставимо тут. */
  const enterHome = (key: string): void => {
    rememberTenantSelection(key);
    screens.reload?.();
    navigate("/day");
  };

  const join = async (): Promise<void> => {
    setJoining(true);
    const result = await state.join();
    setJoining(false);
    if (result === "requested") setNotice(labels.joinRequested);
    if (result === "failed") setNotice(labels.joinFailed);
    if (result === "member" && community) enterHome(community.key);
  };

  const enter = (): void => {
    if (community?.member) enterHome(community.key);
    else void join();
  };

  /** Та сама дія, що й у великої кнопки: верхня смуга лише повторює її словами. */
  const commerceAction = (): void => enter();

  const ctaLabel = community?.member
    ? labels.openAction
    : labels.joinWithPrice.replace("{price}", priceLabel(community?.price ?? 0));

  const toggleLike = (): void => {
    setLiked((was) => {
      writeFavorite(communityKey, !was);
      return !was;
    });
  };

  return (
    <main className="wb-comm">
      <header className="wb-comm-bar">
        <div className="wb-comm-bar-inner">
          <button
            type="button"
            className="wb-comm-bar-back"
            aria-label={labels.back}
            onClick={() => navigate("/")}
          >
            <Icon name="arrow-left" size={22} />
          </button>
          {community ? (
            <>
              <span className="wb-comm-bar-logo" aria-hidden="true">
                {community.cover ? (
                  <img className="wb-comm-bar-logo-img" src={community.cover} alt="" />
                ) : (
                  community.name.slice(0, 1)
                )}
              </span>
              <span className="wb-comm-bar-name">{community.name}</span>
            </>
          ) : null}
          {/* У Skool у смузі стоїть лише вхід для гостя; учаснику там нічого не
            дублює кнопку під обкладинкою. */}
          {community && !community.member ? (
            <button type="button" className="wb-comm-bar-action" onClick={commerceAction}>
              {labels.loginAction}
            </button>
          ) : null}
        </div>
      </header>

      {state.status === "loading" && (
        <div className="wb-comm-body">
          <div className="wb-comm-skeleton" />
          <p className="wb-text-muted">{labels.loading}</p>
        </div>
      )}

      {state.status === "failed" && (
        <div className="wb-comm-body">
          <div className="wb-empty">
            <span className="wb-empty-icon">
              <Icon name="warning" size={32} />
            </span>
            <p className="wb-text-red">{labels.failed}</p>
            <button type="button" className="wb-btn wb-btn-secondary" onClick={state.retry}>
              {labels.retry}
            </button>
          </div>
        </div>
      )}

      {state.status === "missing" && (
        <div className="wb-comm-body">
          <div className="wb-empty">
            <span className="wb-empty-icon">
              <Icon name="warning" size={32} />
            </span>
            <p className="wb-text-muted">{labels.missing}</p>
            <button type="button" className="wb-btn wb-btn-secondary" onClick={state.retry}>
              {labels.retry}
            </button>
          </div>
        </div>
      )}

      {community && state.status === "ready" && (
        <div className="wb-comm-body">
          <div className="wb-comm-main">
            {/* Серце в Skool стоїть праворуч від назви, на одній лінії з нею. */}
            <div className="wb-comm-head">
              <h1 className="wb-comm-title">{community.name}</h1>
              <button
                type="button"
                className={`wb-comm-heart${liked ? " is-on" : ""}`}
                aria-label={liked ? labels.favoriteRemove : labels.favoriteAdd}
                aria-pressed={liked}
                onClick={toggleLike}
              >
                <Icon name="heart" size={24} />
              </button>
            </div>

            <p
              className="wb-comm-rating"
              aria-label={labels.ratingOf
                .replace("{rating}", ratingValue(state.average ?? 0))
                .replace("{count}", String(state.count))}
            >
              {state.count > 0 ? (
                <>
                  <Stars value={state.average ?? 0} />
                  <span>
                    {labels.reviewsTitle
                      .replace("{rating}", ratingValue(state.average ?? 0))
                      .replace("{count}", String(state.count))}
                  </span>
                </>
              ) : (
                <span>{labels.noRatingYet}</span>
              )}
            </p>

            <div className="wb-comm-cover">
              {community.cover ? (
                <img className="wb-comm-cover-img" src={community.cover} alt="" />
              ) : (
                <span className="wb-comm-cover-fallback" aria-hidden="true">
                  {community.name.slice(0, 1)}
                </span>
              )}
            </div>

            <div className="wb-comm-facts">
              <span className="wb-comm-fact">
                <Icon name={community.mode === "request" ? "lock" : "unlock"} size={20} />
                <span className="wb-comm-fact-text">
                  {community.mode === "request" ? labels.privateMode : labels.openMode}
                </span>
              </span>
              <span className="wb-comm-fact">
                <Icon name="users" size={20} />
                <span className="wb-comm-fact-text">
                  {labels.members.replace("{count}", peopleLabel(community.members))}
                </span>
              </span>
              <span className="wb-comm-fact">
                <Icon name="tag" size={20} />
                <span className="wb-comm-fact-text">{priceLabel(community.price)}</span>
              </span>
              {community.owner ? (
                <span className="wb-comm-fact">
                  <Icon name="user" size={20} />
                  <span className="wb-comm-fact-text">
                    {labels.byOwner} {community.owner}
                  </span>
                </span>
              ) : null}
            </div>

            <button type="button" className="wb-comm-join" disabled={joining} onClick={enter}>
              {ctaLabel}
            </button>

            {notice && <p className="wb-comm-notice">{notice}</p>}

            {community.description ? <p className="wb-comm-desc">{community.description}</p> : null}

            <section className="wb-comm-reviews" aria-label={labels.reviewsLabel}>
              {state.count > 0 ? (
                <>
                  <div className="wb-comm-reviews-head">
                    <h2 className="wb-comm-reviews-title">
                      <Icon name="star" size={22} className="wb-comm-star is-on" />
                      {labels.reviewsTitle
                        .replace("{rating}", ratingValue(state.average ?? 0))
                        .replace("{count}", String(state.count))}
                    </h2>
                    <button
                      type="button"
                      className="wb-comm-filter"
                      aria-label={labels.filterLabel}
                      aria-pressed={sort === "top"}
                      onClick={() => setSort((was) => (was === "new" ? "top" : "new"))}
                    >
                      <Icon name="filter" size={18} />
                    </button>
                  </div>
                  <p className="wb-comm-sort">{sort === "new" ? labels.sortNew : labels.sortTop}</p>
                  <div className="wb-comm-reviews-list">
                    {[...state.reviews]
                      .sort((left, right) =>
                        sort === "top"
                          ? right.rating - left.rating ||
                            right.createdAt.localeCompare(left.createdAt)
                          : right.createdAt.localeCompare(left.createdAt),
                      )
                      .map((review) => (
                        <ReviewCard key={review.id} review={review} />
                      ))}
                  </div>
                </>
              ) : (
                <p className="wb-text-muted">{labels.reviewsEmpty}</p>
              )}
              {community.member ? <ReviewForm onSave={state.save} /> : null}
            </section>
          </div>

          {/* Права колонка Skool: обкладинка, назва, опис, статистика й та сама
              кнопка участі. Числа — з даних спільноти: учасники, відгуки й
              один власник-адмін; «онлайн» сервер не віддає, тож його немає. */}
          <aside className="wb-comm-side" aria-label={labels.reviewsLabel}>
            <div className="wb-comm-side-card">
              <div className="wb-comm-side-cover">
                {community.cover ? (
                  <img className="wb-comm-cover-img" src={community.cover} alt="" />
                ) : (
                  <span className="wb-comm-cover-fallback" aria-hidden="true">
                    {community.name.slice(0, 1)}
                  </span>
                )}
              </div>
              <div className="wb-comm-side-body">
                <p className="wb-comm-side-name">{community.name}</p>
                {community.description ? (
                  <p className="wb-comm-side-desc">{community.description}</p>
                ) : null}
                <div className="wb-comm-side-stats">
                  <div className="wb-comm-side-stat">
                    <b>{peopleLabel(community.members)}</b>
                    <span>{labels.statMembers}</span>
                  </div>
                  <div className="wb-comm-side-stat">
                    <b>{state.count}</b>
                    <span>{labels.statReviews}</span>
                  </div>
                  {community.owner ? (
                    <div className="wb-comm-side-stat">
                      <b>1</b>
                      <span>{labels.statAdmins}</span>
                    </div>
                  ) : null}
                </div>
                <button type="button" className="wb-comm-join" disabled={joining} onClick={enter}>
                  {ctaLabel}
                </button>
              </div>
            </div>
          </aside>
        </div>
      )}
    </main>
  );
}
