/**
 * Головна спільноти з розкладкою Skool (`docs/COMMUNITIES.md`, P7): смуга з
 * поверненням, назва, зірки, обкладинка, факти, кнопка входу, опис, відгуки.
 * Стоїть на `/`, коли людину вже обрано в спільноту; каталог — окремий екран.
 *
 * @module web-platform-dev/src/pages/communities/CommunityLanding
 */

import { useState, type FormEvent, type ReactElement } from "react";
import { useNavigate } from "react-router-dom";
import { Icon } from "@wwwuabot/shared";
import { MENU_LABEL, useScreenChrome } from "@wwwuabot/ui/nav";
import { useMenuOpen } from "@/layout/menu-open";
import { rememberTenantSelection } from "@/layout/tenant-selection";
import { useScreens } from "@/layout/useScreens";
import { REVIEW_BODY_MAX, type CommunityReview } from "@/shared/api/communities.api";
import labels from "./community-labels.json";
import { peopleLabel, priceLabel, ratingLine, ratingValue } from "./community-format";
import { useCommunityLanding } from "./useCommunityLanding";

/** П'ять зірок: залиті за оцінкою, решта — контуром, як у Skool. */
function Stars({ value }: { value: number }): ReactElement {
  return (
    <span className="wb-comm-stars" aria-hidden="true">
      {Array.from({ length: 5 }, (_, index) => (
        <Icon
          key={index}
          name="star"
          size={16}
          className={`wb-comm-star${index < Math.round(value) ? " is-on" : ""}`}
        />
      ))}
    </span>
  );
}

/** Дата відгуку: «грудень 2026» — так само коротко, як «Oct 2026» у Skool. */
function reviewDate(value: string): string {
  const date = new Date(value.includes("T") ? value : `${value.replace(" ", "T")}Z`);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("uk-UA", { month: "long", year: "numeric" });
}

function ReviewCard({ review }: { review: CommunityReview }): ReactElement {
  return (
    <article className="wb-comm-review">
      <span className="wb-comm-review-avatar" aria-hidden="true">
        {review.author.photo ? (
          <img className="wb-comm-review-photo" src={review.author.photo} alt="" loading="lazy" />
        ) : (
          review.author.name.slice(0, 1).toUpperCase()
        )}
      </span>
      <div className="wb-comm-review-body">
        <div className="wb-comm-review-head">
          <span className="wb-comm-review-name">{review.author.name}</span>
          <Stars value={review.rating} />
        </div>
        {review.body ? <p className="wb-comm-review-text">{review.body}</p> : null}
        <span className="wb-comm-review-date">{reviewDate(review.createdAt)}</span>
      </div>
    </article>
  );
}

/**
 * Свій відгук учасника: зірки обираються дотиком, текст — необов'язковий.
 * Кнопка мовчить, поки оцінки немає: без зірок відгук не має сенсу.
 */
function ReviewForm({
  onSave,
}: {
  onSave: (rating: number, body: string) => Promise<"saved" | "failed">;
}): ReactElement {
  const [rating, setRating] = useState(0);
  const [text, setText] = useState("");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<"" | "saved" | "failed">("");

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (!rating || saving) return;
    setSaving(true);
    const result = await onSave(rating, text.trim());
    setSaving(false);
    setNotice(result);
  };

  return (
    <form className="wb-comm-form" onSubmit={(event) => void submit(event)}>
      <h3 className="wb-comm-form-title">{labels.formTitle}</h3>
      <p className="wb-comm-form-hint">{labels.formHint}</p>
      <div className="wb-comm-picker" role="group" aria-label={labels.formStars}>
        {Array.from({ length: 5 }, (_, index) => {
          const value = index + 1;
          return (
            <button
              key={value}
              type="button"
              className={`wb-comm-pick${value <= rating ? " is-on" : ""}`}
              aria-label={labels.formStar.replace("{value}", String(value))}
              aria-pressed={value <= rating}
              onClick={() => setRating(value)}
            >
              <Icon name="star" size={26} />
            </button>
          );
        })}
      </div>
      <label className="wb-label" htmlFor="wb-comm-review-body">
        {labels.formBody}
      </label>
      <textarea
        id="wb-comm-review-body"
        className="wb-textarea"
        rows={3}
        maxLength={REVIEW_BODY_MAX}
        placeholder={labels.formBodyPlaceholder}
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      <div className="wb-comm-form-actions">
        <button type="submit" className="wb-btn wb-btn-primary" disabled={!rating || saving}>
          {saving ? labels.formSaving : labels.formSave}
        </button>
        {notice ? (
          <p className={notice === "saved" ? "wb-comm-form-saved" : "wb-text-red"}>
            {notice === "saved" ? labels.formSaved : labels.formFailed}
          </p>
        ) : null}
      </div>
    </form>
  );
}

export interface CommunityLandingProps {
  /** Ключ спільноти, обраної в каталозі. */
  communityKey: string;
}

export function CommunityLanding({ communityKey }: CommunityLandingProps): ReactElement {
  const navigate = useNavigate();
  const openMenu = useMenuOpen();
  const screens = useScreens();
  const state = useCommunityLanding(communityKey);
  const [joining, setJoining] = useState(false);
  const [notice, setNotice] = useState("");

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

  return (
    <main className="wb-comm">
      <header className="wb-comm-bar">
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
        <button
          type="button"
          className="wb-comm-bar-menu"
          aria-label={MENU_LABEL}
          onClick={() => openMenu?.()}
        >
          <Icon name="menu" size={22} />
        </button>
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
          <h1 className="wb-comm-title">{community.name}</h1>

          {state.count > 0 && (
            <p
              className="wb-comm-rating"
              aria-label={labels.ratingOf
                .replace("{rating}", ratingValue(state.average ?? 0))
                .replace("{count}", String(state.count))}
            >
              <Stars value={state.average ?? 0} />
              <span>{ratingLine(state.average, state.count)}</span>
            </p>
          )}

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
              {community.mode === "request" ? labels.privateMode : labels.openMode}
            </span>
            <span className="wb-comm-fact">
              <Icon name="users" size={20} />
              {labels.members.replace("{count}", peopleLabel(community.members))}
            </span>
            <span className="wb-comm-fact">
              <Icon name="tag" size={20} />
              {priceLabel(community.price)}
            </span>
            {community.owner ? (
              <span className="wb-comm-fact">
                <Icon name="user" size={20} />
                {labels.byOwner} {community.owner}
              </span>
            ) : null}
          </div>

          <button type="button" className="wb-comm-join" disabled={joining} onClick={enter}>
            {community.member ? labels.openAction : labels.joinAction}
          </button>

          {notice && <p className="wb-comm-notice">{notice}</p>}

          {community.description ? <p className="wb-comm-desc">{community.description}</p> : null}

          <section className="wb-comm-reviews" aria-label={labels.reviewsLabel}>
            {state.count > 0 ? (
              <>
                <h2 className="wb-comm-reviews-title">
                  <Icon name="star" size={18} className="wb-comm-star is-on" />
                  {labels.reviewsTitle
                    .replace("{rating}", ratingValue(state.average ?? 0))
                    .replace("{count}", String(state.count))}
                </h2>
                <div className="wb-comm-reviews-list">
                  {state.reviews.map((review) => (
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
      )}
    </main>
  );
}
