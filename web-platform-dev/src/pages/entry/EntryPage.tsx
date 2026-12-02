/**
 * Головна — обкладинка й вітрина спільнот: на обкладинці назва продукту, а
 * нижче одразу каталог спільнот (пошук, теги, картки) — замість списку
 * розділів. Список розділів лишається в меню: те саме джерело, інше місце.
 * Розкладка — `docs/DESIGN_AGREED.md`, розділ 4а.
 *
 * @module web-platform-dev/src/pages/entry/EntryPage
 */

import { useEffect, useRef, type ReactElement } from "react";
import { Icon } from "@wwwuabot/shared";
import { readTenantSelection } from "@/layout/tenant-selection";
import { CommunitiesPage } from "@/pages/communities/CommunitiesPage";
import { CommunityLanding } from "@/pages/communities/CommunityLanding";

/**
 * Скільки зірок-спалахів і відблисків у бульбашках живе на обкладинці. Вони
 * стоять на тих самих місцях, що й намальовані у файлі, — тому це не нові
 * знаки, а спалах наявних.
 */
const STARS = 8;
const GLINTS = 7;

/**
 * Тихий режим: заради нього рух вимикається, а не зменшується. У jsdom
 * `matchMedia` немає — там вважаємо, що рух дозволений (тести не про нього).
 */
function calmMotion(): boolean {
  return (
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

/**
 * Головна платформи: обкладинка, а під нею каталог.
 *
 * Коли людину вже обрано в спільноту, `/` показує її головну — як Skool
 * показує обрану спільноту замість каталогу. Каталог тоді живе окремим
 * екраном `/communities` у меню, а не другим шаром під обкладинкою.
 */
export function EntryPage(): ReactElement {
  const selected = readTenantSelection();
  return selected ? <CommunityLanding communityKey={selected} /> : <PlatformEntry />;
}

function PlatformEntry(): ReactElement {
  const page = useRef<HTMLElement>(null);
  const hero = useRef<HTMLElement>(null);

  // Паралакс — від прокрутки, а не від часу: кадр рухається лише тоді, коли
  // людина гортає, і рівно одним кадром на подію. `will-change` не ставимо:
  // шар і так композитний, а пам’ять на телефоні дорога.
  useEffect(() => {
    const node = hero.current;
    if (!node || calmMotion()) return;
    let frame = 0;
    const paint = () => {
      frame = 0;
      const shift = Math.min(window.scrollY, node.offsetHeight);
      node.style.setProperty("--hero-shift", `${shift}px`);
    };
    const onScroll = () => {
      if (frame === 0) frame = requestAnimationFrame(paint);
    };
    paint();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (frame !== 0) cancelAnimationFrame(frame);
      node.style.removeProperty("--hero-shift");
    };
  }, []);

  // Обкладинка на весь екран не каже, що під нею спільноти: підказка веде туди
  // ж, куди й прокрутка, і не змушує вгадувати, чи каталог узагалі є.
  //
  // Ціль — смуга каталогу, а не сам каталог: смуга липка й стоїть над ним, тож
  // прокрутка до каталогу ставила заголовок «Відкрийте спільноти» їй під низ,
  // і перший екран каталогу починався з «або створіть власну». Смуга — перший
  // рядок каталогу, тож після прокрутки заголовок одразу під нею.
  const toCommunities = () => {
    const root = page.current;
    const target =
      root?.querySelector<HTMLElement>(".wb-disc-bar") ??
      root?.querySelector<HTMLElement>(".wb-disc-head") ??
      root?.querySelector<HTMLElement>(".wb-disc");
    target?.scrollIntoView({ behavior: calmMotion() ? "auto" : "smooth", block: "start" });
  };

  return (
    <main className="wb-showcase" ref={page}>
      <section className="wb-showcase-hero" ref={hero}>
        <span className="wb-showcase-frame">
          <img
            className="wb-showcase-photo"
            src="/media/home-hero.jpg"
            alt=""
            width={880}
            height={1184}
            // Обкладинка — перший екран: кадр просимо найпершим, а не після CSS.
            fetchPriority="high"
            decoding="async"
          />
          <span className="wb-showcase-stars" aria-hidden="true">
            {Array.from({ length: STARS }, (_, index) => (
              <span key={index} />
            ))}
          </span>
          <span className="wb-showcase-glints" aria-hidden="true">
            {Array.from({ length: GLINTS }, (_, index) => (
              <span key={index} />
            ))}
          </span>
        </span>
        <span className="wb-showcase-glow" aria-hidden="true" />
        <div className="wb-showcase-brand">
          <h1 className="wb-showcase-title">ПАЛЯНИЦЯ</h1>
          <p className="wb-showcase-tagline">платформа для своїх</p>
          <button
            type="button"
            className="wb-showcase-cue"
            aria-label="До спільнот"
            onClick={toCommunities}
          >
            <Icon name="arrow-down" size={34} className="wb-showcase-cue__arrow" />
          </button>
        </div>
      </section>

      <CommunitiesPage embedded />
    </main>
  );
}
