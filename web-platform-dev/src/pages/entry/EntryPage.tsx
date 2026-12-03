/**
 * Головна — сторіз: брендовий кадр і афішні кадри, які гортаються вбік.
 * Гортають пальцем, смужками прогресу вгорі, стрілками й номерами сторінок
 * унизу або тиканням у ліву чи праву половину кадру. Останній кадр — меню
 * платформи: у ньому живуть усі переходи в розділи (`docs/HOME_STORIES.md`).
 *
 * @module web-platform-dev/src/pages/entry/EntryPage
 */

import { useEffect, useRef, useState, type ReactElement } from "react";
import { useNavigate } from "react-router-dom";
import { Icon } from "@wwwuabot/shared";
import { MENU_LABEL } from "@wwwuabot/ui/nav";
import { useMenuOpen } from "@/layout/menu-open";
import labels from "./entry-labels.json";
import { HOME_STORIES } from "./home-stories";

/**
 * Скільки зірок-спалахів і відблисків у бульбашках живе на брендовому кадрі.
 * Вони стоять на тих самих місцях, що й намальовані у файлі, — тому це не нові
 * знаки, а спалах наявних.
 */
const STARS = 8;
const GLINTS = 7;
/** Брендовий кадр + афішні: за цим числом рахуються номери сторінок. */
const TOTAL = HOME_STORIES.length + 1;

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

interface StoryPagerProps {
  /** Номер поточного кадру з нуля. */
  active: number;
  /** Скільки кадрів у колоді. */
  total: number;
  /** Перехід на кадр — той самий, що й у свайпа: одна дорога для всіх. */
  onGo: (index: number) => void;
}

/**
 * Стрілки й номери сторінок замість кнопки «Перейти»: на краях колоди стрілка
 * приглушена, а номер показує, де людина стоїть, і одразу веде туди.
 */
function StoryPager({ active, total, onGo }: StoryPagerProps): ReactElement {
  return (
    <nav className="wb-story-pager" aria-label={labels.pagerLabel}>
      <button
        type="button"
        className="wb-story-page"
        aria-label={labels.prevPageLabel}
        disabled={active === 0}
        onClick={() => onGo(active - 1)}
      >
        <Icon name="arrow-left" size={18} />
      </button>
      <span className="wb-story-nums">
        {Array.from({ length: total }, (_, index) => (
          <button
            key={index}
            type="button"
            className={`wb-story-num${index === active ? " is-active" : ""}`}
            aria-label={labels.pageLabel.replace("{n}", String(index + 1))}
            aria-current={index === active ? "page" : undefined}
            onClick={() => onGo(index)}
          >
            {index + 1}
          </button>
        ))}
      </span>
      <button
        type="button"
        className="wb-story-page"
        aria-label={labels.nextPageLabel}
        disabled={active === total - 1}
        onClick={() => onGo(active + 1)}
      >
        <Icon name="arrow-right" size={18} />
      </button>
    </nav>
  );
}

export function EntryPage(): ReactElement {
  const navigate = useNavigate();
  const openMenu = useMenuOpen();
  const track = useRef<HTMLDivElement>(null);
  const hero = useRef<HTMLElement>(null);
  const [active, setActive] = useState(0);

  // Активний кадр рахуємо від прокрутки, а не від кліку: свайп, смужки й номери
  // мусять показувати те саме, інакше підсвітка бреше про поточний кадр.
  useEffect(() => {
    const node = track.current;
    if (!node) return;
    const onScroll = () => {
      if (node.clientWidth === 0) return;
      const index = Math.round(node.scrollLeft / node.clientWidth);
      setActive(Math.min(TOTAL - 1, Math.max(0, index)));
    };
    onScroll();
    node.addEventListener("scroll", onScroll, { passive: true });
    return () => node.removeEventListener("scroll", onScroll);
  }, []);

  // Паралакс брендового кадру — від гортання сторіз, а не від часу: зірки
  // зсуваються рівно настільки, наскільки кадр пішов убік. `will-change` не
  // ставимо: шар і так композитний, а пам’ять на телефоні дорога.
  useEffect(() => {
    const node = hero.current;
    const deck = track.current;
    if (!node || !deck || calmMotion()) return;
    let frame = 0;
    const paint = () => {
      frame = 0;
      node.style.setProperty("--hero-shift", `${Math.min(deck.scrollLeft, node.offsetWidth)}px`);
    };
    const onScroll = () => {
      if (frame === 0) frame = requestAnimationFrame(paint);
    };
    paint();
    deck.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      deck.removeEventListener("scroll", onScroll);
      if (frame !== 0) cancelAnimationFrame(frame);
      node.style.removeProperty("--hero-shift");
    };
  }, []);

  const slideTo = (index: number): void => {
    const node = track.current;
    if (!node) return;
    const left = node.clientWidth * index;
    if (typeof node.scrollTo === "function") {
      node.scrollTo({ left, behavior: calmMotion() ? "auto" : "smooth" });
      return;
    }
    node.scrollLeft = left;
  };

  return (
    <main className="wb-showcase wb-stories">
      <div className="wb-stories-track" ref={track}>
        <section
          className="wb-story wb-showcase-hero"
          ref={hero}
          aria-roledescription={labels.storyRole}
          aria-label={labels.heroLabel.replace("{total}", String(TOTAL))}
        >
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
          <button
            type="button"
            className="wb-story-zone wb-story-zone--next"
            aria-label={labels.nextZoneLabel}
            onClick={() => slideTo(1)}
          />
          <div className="wb-showcase-brand">
            <h1 className="wb-showcase-title">ПАЛЯНИЦЯ</h1>
            <p className="wb-showcase-tagline">платформа для своїх</p>
            <StoryPager active={active} total={TOTAL} onGo={slideTo} />
          </div>
        </section>

        {HOME_STORIES.map((story, index) => (
          <section
            key={story.id}
            className="wb-story"
            data-story={story.id}
            aria-roledescription={labels.storyRole}
            aria-label={labels.storyLabel
              .replace("{n}", String(index + 2))
              .replace("{total}", String(TOTAL))
              .replace("{title}", story.title)}
          >
            <img
              className="wb-story-art"
              src={story.image}
              alt=""
              width={752}
              height={1392}
              loading="lazy"
              decoding="async"
            />
            {/* Половини кадру — справжні кнопки: тикання вліво/вправо гортає,
                а клавіатура й читач екрана бачать те саме, що й палець. */}
            <button
              type="button"
              className="wb-story-zone wb-story-zone--prev"
              aria-label={labels.prevZoneLabel}
              onClick={() => slideTo(index)}
            />
            <button
              type="button"
              className="wb-story-zone wb-story-zone--next"
              aria-label={labels.nextZoneLabel}
              disabled={index === HOME_STORIES.length - 1}
              onClick={() => slideTo(index + 2)}
            />

            {/* Кадр-меню: замість заголовка й підпису — блоки пунктів. Це єдине
                меню платформи, тож кожен пункт веде у свій екран. */}
            {story.menu ? (
              <div className="wb-story-menu">
                <div className="wb-story-menu-groups">
                  {story.menu.map((group) => (
                    <section className="wb-story-menu-group" key={group.key}>
                      <p className="wb-story-menu-caption">{group.title}</p>
                      <div className="wb-story-menu-list">
                        {group.items.map((item) => (
                          <button
                            key={item.key}
                            type="button"
                            className="wb-story-tile"
                            data-tone={item.tone}
                            onClick={() => navigate(item.to)}
                          >
                            <span className="wb-story-tile-icon" aria-hidden="true">
                              <Icon name={item.icon} size={18} />
                            </span>
                            <span className="wb-story-tile-label">{item.label}</span>
                            <span className="wb-story-tile-chevron" aria-hidden="true">
                              <Icon name="chevron-right" size={16} />
                            </span>
                          </button>
                        ))}
                      </div>
                    </section>
                  ))}
                </div>
                <StoryPager active={active} total={TOTAL} onGo={slideTo} />
              </div>
            ) : (
              <div className="wb-story-body">
                <span className="wb-story-head">
                  <h2 className="wb-story-title">{story.title}</h2>
                </span>
                <p className="wb-story-pitch">{story.pitch}</p>
                <StoryPager active={active} total={TOTAL} onGo={slideTo} />
              </div>
            )}
          </section>
        ))}
      </div>

      <div className="wb-stories-top">
        <div className="wb-stories-progress" role="group" aria-label={labels.progressLabel}>
          {Array.from({ length: TOTAL }, (_, index) => (
            <button
              key={index}
              type="button"
              className={`wb-stories-seg${index === active ? " is-active" : ""}`}
              aria-label={labels.segmentLabel
                .replace("{n}", String(index + 1))
                .replace("{total}", String(TOTAL))}
              aria-pressed={index === active}
              onClick={() => slideTo(index)}
            >
              <span className="wb-stories-bar" aria-hidden="true" />
            </button>
          ))}
        </div>
        <button
          type="button"
          className="wb-stories-menu"
          aria-label={MENU_LABEL}
          onClick={() => openMenu?.()}
        >
          <Icon name="menu" size={22} />
        </button>
      </div>
    </main>
  );
}
