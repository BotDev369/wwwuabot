/**
 * Відгуки на головній спільноти: зірки, картка відгуку з «Показати більше» і
 * форма свого відгуку. Винесено з `CommunityLanding`, щоб екран лишався
 * розкладкою, а не всім одразу.
 *
 * @module web-platform-dev/src/pages/communities/CommunityReviews
 */

import { useState, type FormEvent, type ReactElement } from "react";
import { Icon } from "@wwwuabot/shared";
import { REVIEW_BODY_MAX, type CommunityReview } from "@/shared/api/communities.api";
import labels from "./community-labels.json";

export function Stars({ value }: { value: number }): ReactElement {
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

export function ReviewCard({ review }: { review: CommunityReview }): ReactElement {
  const [open, setOpen] = useState(false);
  // Довгий відгук спершу обрізаний — як «See more» у Skool.
  const long = review.body.length > 140;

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
        {review.body ? (
          <p className={`wb-comm-review-text${long && !open ? " is-clamped" : ""}`}>
            {review.body}
          </p>
        ) : null}
        {long ? (
          <button
            type="button"
            className="wb-comm-review-more"
            onClick={() => setOpen((was) => !was)}
          >
            {open ? labels.seeLess : labels.seeMore}
          </button>
        ) : null}
        <span className="wb-comm-review-date">{reviewDate(review.createdAt)}</span>
      </div>
    </article>
  );
}

/**
 * Свій відгук учасника: зірки обираються дотиком, текст — необов'язковий.
 * Кнопка мовчить, поки оцінки немає: без зірок відгук не має сенсу.
 */
export function ReviewForm({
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
