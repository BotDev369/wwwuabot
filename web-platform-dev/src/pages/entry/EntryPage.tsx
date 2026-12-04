/**
 * Головна — сторіз: велика кругла віньєтка, назва й підпис, які гортаються
 * вбік. Гортають пальцем, смужками прогресу вгорі, стрілками й номерами
 * сторінок унизу або тиканням у ліву чи праву половину кадру. Останній кадр —
 * центр дій: у ньому живуть усі переходи в розділи (`docs/HOME_STORIES.md`).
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

/**
 * Ім'я з Telegram — те саме, що стоїть у шапці клієнта. Це **власне** ім'я
 * людини на її екрані, а не чужі дані: відкриті профілі його не показують
 * (`docs/VISIBILITY.md`). Без імені вітання просто немає.
 */
function telegramFirstName(): string {
  const user = window.Telegram?.WebApp?.initDataUnsafe?.user as { first_name?: string } | undefined;
  return user?.first_name?.trim() ?? "";
}

/**
 * Кругла віньєтка кадру: фото тануть у полотно довгим розчиненням, тож межі
 * файлу не видно. Один компонент на всі кадри — інакше три копії розійшлися б
 * першою ж правкою.
 */
function StoryVignette({
  src,
  priority = false,
}: {
  src: string;
  priority?: boolean;
}): ReactElement {
  return (
    <span className="wb-story-vignette">
      <img
        className="wb-story-vignette-art"
        src={src}
        alt=""
        width={1000}
        height={1000}
        // Перший екран просить кадр найпершим, решта — коли дійде черга.
        fetchPriority={priority ? "high" : undefined}
        loading={priority ? undefined : "lazy"}
        decoding="async"
      />
    </span>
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
  const [active, setActive] = useState(0);
  const hello = telegramFirstName();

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
          className="wb-story"
          data-story="hero"
          aria-roledescription={labels.storyRole}
          aria-label={labels.heroLabel.replace("{total}", String(TOTAL))}
        >
          <button
            type="button"
            className="wb-story-zone wb-story-zone--next"
            aria-label={labels.nextZoneLabel}
            onClick={() => slideTo(1)}
          />
          <div className="wb-story-body">
            <span className="wb-story-scene">
              <StoryVignette src="/media/home-hero-vignette.webp" priority />
              <span className="wb-story-copy">
                <span className="wb-story-text">
                  {hello ? (
                    <p className="wb-showcase-hello">{labels.hello.replace("{name}", hello)}</p>
                  ) : null}
                  <h1 className="wb-showcase-title">ПАЛЯНИЦЯ</h1>
                  <span className="wb-story-desc">
                    <p className="wb-showcase-tagline">платформа для своїх</p>
                    <p className="wb-showcase-note">{labels.heroNote}</p>
                  </span>
                </span>
              </span>
            </span>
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

            <div className="wb-story-body">
              <span className="wb-story-scene">
                {story.image ? <StoryVignette src={story.image} /> : null}
                <span className="wb-story-copy">
                  <span className="wb-story-text">
                    <h2 className="wb-story-title">{story.title}</h2>
                    <span className="wb-story-desc">
                      <p className="wb-story-pitch">{story.pitch}</p>
                      {story.note ? <p className="wb-story-note">{story.note}</p> : null}
                    </span>
                  </span>
                  {/* Кадр-центр дій: п'ять коротких переходів у два стовпці.
                    Це навігація платформи, а не текст. */}
                  {story.actions ? (
                    <span className="wb-story-actions">
                      {story.actions.map((action) => (
                        <button
                          key={action.key}
                          type="button"
                          className="wb-story-action"
                          onClick={() => navigate(action.to)}
                        >
                          <span className="wb-story-action-icon" aria-hidden="true">
                            <Icon name={action.icon} size={18} />
                          </span>
                          <span className="wb-story-action-label">{action.label}</span>
                        </button>
                      ))}
                    </span>
                  ) : null}
                </span>
              </span>
              <StoryPager active={active} total={TOTAL} onGo={slideTo} />
            </div>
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
