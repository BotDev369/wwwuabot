/**
 * Категорії рядка чіпів вітрини — підписи, порядок і емодзі з DOM живого
 * `skool.com/discovery` (`textContent`), не вигадані. `match` — підрядки для
 * пошуку в теґах, назві й описі; порожній `match` — без звуження, як
 * `🔥 Trending` (у Skool це сортування за популярністю).
 *
 * @module web-platform-dev/src/pages/communities/communities-categories
 */

export interface DiscoveryCategory {
  /** Сталий ключ для стану вибраного чіпа. */
  key: string;
  /** Підпис чіпа — дослівно як у Skool, з емодзі, де воно є. */
  label: string;
  /** Підрядки для пошуку в теґах/назві/описі; порожньо — не звужує. */
  match: readonly string[];
}

export const DISCOVERY_CATEGORIES: readonly DiscoveryCategory[] = [
  { key: "trending", label: "🔥 Trending", match: [] },
  { key: "ai-automation", label: "AI Automation", match: ["ai", "automation", "автоматиз", "ші"] },
  { key: "ai-video", label: "AI Video", match: ["video", "відео"] },
  { key: "side-hustles", label: "Side Hustles", match: ["hustle", "side", "підробіт", "додатков"] },
  {
    key: "ads-marketing",
    label: "Ads & Marketing",
    match: ["ads", "marketing", "маркет", "реклам"],
  },
  { key: "ecom", label: "Ecom", match: ["ecom", "commerce", "shop", "магазин"] },
  {
    key: "youtube-social",
    label: "YouTube & Social",
    match: ["youtube", "social", "instagram", "tiktok", "соцмереж"],
  },
  { key: "trading", label: "Trading", match: ["trading", "trade", "трейд", "бірж"] },
  { key: "business", label: "Business", match: ["business", "бізнес"] },
  {
    key: "health-fitness",
    label: "Health & Fitness",
    match: ["health", "fitness", "спорт", "фітнес", "здоров"],
  },
  { key: "peptides", label: "Peptides", match: ["peptide", "пептид"] },
  {
    key: "credit-funding",
    label: "Credit Repair & Funding",
    match: ["credit", "кредит", "funding"],
  },
  { key: "sales", label: "Sales", match: ["sales", "продаж"] },
  { key: "sports", label: "Sports", match: ["sport", "спорт"] },
  { key: "real-estate", label: "Real Estate", match: ["real estate", "нерухом"] },
  {
    key: "self-improvement",
    label: "Self Improvement",
    match: ["self", "improvement", "саморозв"],
  },
  { key: "spirituality", label: "Spirituality", match: ["spirit", "духов", "медитац"] },
  { key: "faith", label: "Faith", match: ["faith", "вір", "церкв"] },
  { key: "arts-crafts", label: "Arts & Crafts", match: ["art", "craft", "мистец", "рукоділ"] },
  { key: "home-trades", label: "Home Service & Trades", match: ["home", "trades", "ремонт"] },
  {
    key: "careers",
    label: "Job Search & Careers",
    match: ["job", "career", "робот", "кар'єр", "кар’єр"],
  },
  {
    key: "education",
    label: "Education & Test Prep",
    match: ["education", "test", "освіт", "навчан"],
  },
  { key: "fashion-beauty", label: "Fashion & Beauty", match: ["fashion", "beauty", "мод", "крас"] },
  { key: "relationships", label: "Relationships", match: ["relationship", "стосунк"] },
  { key: "languages", label: "Languages", match: ["language", "мов"] },
  { key: "music", label: "Music", match: ["music", "музик"] },
  { key: "gaming", label: "Gaming", match: ["gaming", "game", "ігр", "гейм"] },
  { key: "personal-finance", label: "Personal Finance", match: ["finance", "фінанс", "інвест"] },
  { key: "pets", label: "Pets & Animals", match: ["pet", "animal", "тварин"] },
  { key: "parenting", label: "Parenting", match: ["parent", "батьк", "діт"] },
  { key: "travel", label: "Travel", match: ["travel", "подорож", "туризм"] },
  { key: "nature", label: "Nature & Outdoors", match: ["nature", "outdoor", "природ", "похід"] },
];

/**
 * Чи підходить спільнота під категорію. Короткі підрядки (≤3 символи) шукаємо
 * цілим словом, щоб `ai` не ловило `email`, а решту — як підрядок.
 */
export function matchesCategory(
  category: DiscoveryCategory,
  community: { name: string; description: string; features: readonly string[] },
): boolean {
  if (category.match.length === 0) return true;
  const tags = community.features.join(" ").toLowerCase();
  const text = `${community.name} ${community.description}`.toLowerCase();
  return category.match.some((needle) => {
    // Довгі підрядки — основи слів («подорож» ловить «Подорожі»), тому шукаємо
    // як підрядок; короткі — цілим словом, щоб `ai` не ловило `email`.
    if (needle.length > 3) return tags.includes(needle) || text.includes(needle);
    const word = new RegExp(`(^|[^\\p{L}\\p{N}])${needle}($|[^\\p{L}\\p{N}])`, "u");
    return word.test(tags) || word.test(text);
  });
}
