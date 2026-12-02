/**
 * Числа картки й головної спільноти в тому вигляді, у якому їх бачить людина:
 * люди, ціна й зірки. Один модуль на два екрани — інакше «31,6 тис.» на картці
 * й на головній розійшлися б на першій правці.
 *
 * @module web-platform-dev/src/pages/communities/community-format
 */

import labels from "./communities-labels.json";

/** Люди як у Skool: до тисячі — число, далі — «31,6 тис.». */
export function peopleLabel(count: number): string {
  if (count < 1000) return String(count);
  const thousands = Math.round(count / 100) / 10;
  const pretty = Number.isInteger(thousands)
    ? String(thousands)
    : thousands.toFixed(1).replace(".", ",");
  return `${pretty} ${labels.thousands}`;
}

/** Ціна в гривнях за місяць; `0` — безкоштовно (так само, як у Skool). */
export function priceLabel(cents: number): string {
  if (cents <= 0) return labels.free;
  const hryvnia = cents / 100;
  const pretty = Number.isInteger(hryvnia) ? String(hryvnia) : hryvnia.toFixed(2);
  return labels.perMonth.replace("{price}", pretty);
}

/** Середня оцінка з одним знаком після коми — «4,9», як у Skool «4.9». */
export function ratingValue(rating: number): string {
  return rating.toFixed(1).replace(".", ",");
}

/** Рядок зірок: «4,9 (332)» — оцінка й кількість відгуків у дужках. */
export function ratingLine(rating: number | null, reviews: number): string {
  return `${ratingValue(rating ?? 0)} (${reviews})`;
}
