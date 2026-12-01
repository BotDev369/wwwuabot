/**
 * Службові сторінки: рядки `platform_pages`, які **не є контентом** — оголошення
 * спільноти (`docs/COMMUNITIES.md`, P2) не має адреси в продукті: ні маршруту, ні
 * пошуку, ні списків. Перелік один на весь продукт — інакше кожен читач тримав би
 * свою копію правила, і новий рядок протікав би в тому, який забули.
 *
 * @module @wwwuabot/shared/pages
 */

/** Адреса оголошення спільноти — службова, а не контентна. */
export const COMMUNITY_HOME_SLUG = "community-home";

/** Усі службові адреси `platform_pages`. */
export const SERVICE_PAGE_SLUGS: readonly string[] = [COMMUNITY_HOME_SLUG];

const SERVICE = new Set(SERVICE_PAGE_SLUGS);

/**
 * Чи це службовий рядок, який не можна показувати як сторінку.
 *
 * Приймає й `null`: `slug` приходить із D1, і відсутня колонка не має валити
 * список — невідоме значення читається як «звичайна сторінка».
 */
export function isServicePageSlug(slug: string | null | undefined): boolean {
  return typeof slug === "string" && SERVICE.has(slug.trim());
}
