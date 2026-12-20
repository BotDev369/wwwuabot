/**
 * Смуга керування колекцією: пошук, вибори, перемикач і чипи вибраного.
 *
 * Спільний кирпичик; склад виборів знає екран, вигляд і поведінка — тут.
 * Розгорнуте пояснення — `docs/COLLECTIONS.md` (правила 18, 20).
 *
 * @module @wwwuabot/ui/collection
 */

import { useState, type ReactElement } from "react";
import { Icon, type IconName } from "@wwwuabot/shared";
import { MenuModal, type MenuItem } from "../menu";
import { CollectionViewSwitch } from "./CollectionViewSwitch";
import type { CollectionView } from "./types";

/** Один вибір смуги: клітинка-знак і поверхня з варіантами. */
export interface ToolbarPicker {
  /** Стабільний ключ React-списку й пікера. */
  key: string;
  /** Ім'я вибору — воно ж стоїть у шапці поверхні. */
  label: string;
  /** Знак клітинки. Різний навмисно: однаковий не сказав би, чим різняться дії. */
  icon: IconName;
  /** Поточний вибір словами: у клітинці лише знак, тож його читає `aria-label`. */
  value: string;
  /** Пункти поверхні — їх будує екран: він один знає свої варіанти. */
  items: MenuItem[];
  /** Підказка в шапці поверхні (напр. «можна вибрати кілька»). */
  hint?: string;
  /** Фільтр зараз діє: знак і підпис у ряді фільтрів стоять акцентом. */
  active?: boolean;
  /**
   * Дотик у списку закриває поверхню. Множинному вибору (хештеги) — ні: інакше
   * після кожного тега поверхню довелось би відкривати заново, а закриває її ✕.
   */
  closeOnSelect?: boolean;
}

/** Чип вибраного: один вибір, який видно очима й знімають дотиком. */
export interface ToolbarChip {
  /** Стабільний ключ React-списку. */
  key: string;
  /** Те, що видно на чипі. */
  label: string;
  /** Ім'я дії для скрінрідера: «прибрати …». */
  action: string;
  /** Що станеться, коли чип прибирають. */
  onClear: () => void;
}

interface CollectionToolbarProps {
  query: string;
  onQueryChange: (query: string) => void;
  /** Чим назвати пошук: «за текстом чи хештегом» — залежить від полів списку. */
  searchLabel: string;
  /**
   * Пошук — клітинка-знак у ряду, а не поле. У смузі, де виборів багато (п'ять
   * фільтрів і дія), поле в спокої не лишає їм місця й обрізає власний підпис;
   * дотик розкриває поле на весь ряд поверх клітинок.
   */
  searchIcon?: boolean;
  /**
   * Вибори — окремим рядом ПІД смугою пошуку, з підписом під кожним знаком.
   * Екран із багатьма фільтрами так лишає в рядку 2 тільки пошук і дію.
   */
  pickersBelow?: boolean;
  pickers: readonly ToolbarPicker[];
  view: CollectionView;
  onViewChange: (view: CollectionView) => void;
  /**
   * Чи показувати клітинку вигляду. Типове — показувати.
   *
   * Список, у якого одна розкладка (списки, які лише читають),
   * мусить мати чим його звузити — але вибір вигляду, який нічого не міняє, це
   * обіцянка без дії (§7). Тому екран каже, чи в нього справді є два вигляди.
   */
  showViewSwitch?: boolean;
  /**
   * Перемикач «розгорнути / згорнути все» разом зі словом, що саме
   * розгортають («нотатки», «контакти»). Без нього клітинки немає.
   */
  toggleAll?: { open: boolean; onToggle: () => void; what: string };
  /**
   * Головна дія списку — «+» останнім у ряду клітинок.
   *
   * Смуга не знає, **що** створюють (повідомлення, нотатку): вона дає дії
   * місце в ряду й тло, а слово лишається в `aria-label`. Тло має **лише**
   * вона — у ряду виборів акцент означає дію, і він там рівно один.
   */
  add?: { label: string; onClick: () => void; showLabel?: boolean };
  /** Чипи вибраного — те, що змінили клітинки. */
  chips?: readonly ToolbarChip[];
  /**
   * Групування списку — горизонтальна смуга вкладок (wb-tabs) у ряду фільтрів.
   * Екран передає варіанти, поточне значення й обробник.
   */
  grouping?: {
    value: string;
    options: readonly { key: string; label: string }[];
    onChange: (key: string) => void;
    label?: string;
  };
  /** Скільки видно зараз і скільки всього: підпис з'являється, коли їх різнить. */
  filtered?: { shown: number; total: number };
}

export function CollectionToolbar({
  query,
  onQueryChange,
  searchLabel,
  searchIcon = false,
  pickersBelow = false,
  pickers,
  view,
  onViewChange,
  showViewSwitch = true,
  toggleAll,
  add,
  chips,
  filtered,
  grouping,
}: CollectionToolbarProps): ReactElement {
  const [openPicker, setOpenPicker] = useState<string | null>(null);
  // Розкрите поле тримає або фокус, або сам текст: згорнути запит, який уже
  // набрано, — це втратити його з очей. Тому стан тут — тільки фокус.
  const [focused, setFocused] = useState(false);
  const [searchExpanded, setSearchExpanded] = useState(false);
  // Коли вибори стоять окремим рядом (`pickersBelow`), у смузі лишаються тільки
  // пошук і дія: поле пошуку тут завжди видиме й на всю вільну ширину.
  const searchOpen = pickersBelow || (searchIcon ? searchExpanded : focused || query.length > 0);

  const picker = pickers.find((item) => item.key === openPicker);
  const chipList = chips ?? [];
  const narrowed = filtered !== undefined && filtered.shown !== filtered.total;

  /**
   * Пункти відкритої поверхні. Вибір закриває її сам — інакше людина мусила б
   * закривати поверхню, хоча вже побачила, що список змінився; мультивибір
   * (`closeOnSelect: false`) лишається відкритим.
   */
  function pickerItems(): MenuItem[] {
    if (!picker) return [];
    if (picker.closeOnSelect === false) return picker.items;
    return picker.items.map((item) => ({
      ...item,
      onSelect: () => {
        item.onSelect();
        setOpenPicker(null);
      },
    }));
  }

  return (
    <div className="wb-tools">
      {/* Один ряд: пошук і клітинки вибору — поруч. */}
      <div
        className={`wb-tools-bar${searchIcon ? " wb-tools-bar--icons" : ""}${
          pickersBelow ? " wb-tools-bar--below" : ""
        }`}
      >
        {!searchIcon && (
          <div className={`wb-tools-search${searchOpen ? " wb-tools-search--open" : ""}`}>
            <Icon name="search" size={16} className="wb-tools-search-icon" />
            {/* Клавіатура телефона: клавіша «Знайти», без автопідказок і
                автозаголовків — пошук вводить людина, а не словник. */}
            <input
              type="search"
              className="wb-input"
              value={query}
              onChange={(event) => onQueryChange(event.target.value)}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              placeholder="Пошук"
              aria-label={searchLabel}
              enterKeyHint="search"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
            />

            {/* Прибрати запит можна й чипом, але той стоїть аж у другому рядку,
                тож у полі лишається своя ✕ — там, де її шукає рука. */}
            {query.length > 0 && (
              <button
                type="button"
                className="wb-tools-search-clear"
                aria-label="Прибрати пошук"
                title="Прибрати пошук"
                onClick={() => onQueryChange("")}
              >
                <Icon name="close" size={14} />
              </button>
            )}
          </div>
        )}

        {searchIcon && searchOpen && (
          <div className="wb-tools-search wb-tools-search--open wb-tools-search--overlay">
            <Icon name="search" size={16} className="wb-tools-search-icon" />
            <input
              type="search"
              className="wb-input"
              value={query}
              autoFocus
              onChange={(event) => onQueryChange(event.target.value)}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              placeholder="Пошук"
              aria-label={searchLabel}
              enterKeyHint="search"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
            />
            <button
              type="button"
              className="wb-tools-search-clear"
              aria-label="Прибрати пошук"
              title="Прибрати пошук"
              onClick={() => {
                if (query.length > 0) onQueryChange("");
                setSearchExpanded(false);
              }}
            >
              <Icon name="close" size={14} />
            </button>
          </div>
        )}

        <div className="wb-tools-controls">
          {searchIcon && !searchOpen && (
            <button
              type="button"
              className="wb-tools-btn"
              aria-label={searchLabel}
              title="Пошук"
              onClick={() => setSearchExpanded(true)}
            >
              <Icon name="search" size={16} />
            </button>
          )}
          {!pickersBelow &&
            pickers.map((item) => (
              <button
                key={item.key}
                type="button"
                className="wb-tools-btn"
                aria-label={`${item.label}: ${item.value}`}
                title={`${item.label}: ${item.value}`}
                onClick={() => setOpenPicker(item.key)}
              >
                <Icon name={item.icon} size={16} />
              </button>
            ))}

          {/* Вигляд — теж вибір, тож стоїть із виборами, а не з перемикачем:
              він відкриває ту саму поверхню, а не діє одразу. */}
          {showViewSwitch && <CollectionViewSwitch view={view} onChange={onViewChange} />}

          {toggleAll && (
            <button
              type="button"
              className={`wb-tools-btn wb-tools-btn--toggle${toggleAll.open ? " wb-tools-btn--on" : ""}`}
              aria-pressed={toggleAll.open}
              aria-label={`${toggleAll.open ? "Згорнути" : "Розгорнути"} всі ${toggleAll.what}`}
              title={`${toggleAll.open ? "Згорнути" : "Розгорнути"} всі ${toggleAll.what}`}
              onClick={toggleAll.onToggle}
            >
              <Icon name={toggleAll.open ? "collapse" : "expand"} size={16} />
            </button>
          )}

          {/* Дія — останньою й **у тому ж ряду**: вона не вибір, а те, що з цього
              списку народжують, і саме тому її видно за тлом, а не за місцем. */}
          {add && (
            <button
              type="button"
              className={`wb-tools-add${add.showLabel ? " wb-tools-add--label" : ""}`}
              aria-label={add.label}
              title={add.label}
              onClick={add.onClick}
            >
              <Icon name="plus" size={18} />
              {add.showLabel && <span className="wb-tools-add-label">{add.label}</span>}
            </button>
          )}
        </div>
      </div>

      {/* Ряд фільтрів із підписом під знаком: сам знак не каже, яке поле він
          звужує, коли фільтрів багато. */}
      {pickersBelow && pickers.length > 0 && (
        <div className="wb-tools-filters">
          {pickers.map((item) => (
            <button
              key={item.key}
              type="button"
              className={`wb-tools-filter${item.active ? " wb-tools-filter--on" : ""}`}
              aria-label={`${item.label}: ${item.value}`}
              title={`${item.label}: ${item.value}`}
              onClick={() => setOpenPicker(item.key)}
            >
              <Icon name={item.icon} size={22} />
              <span className="wb-tools-filter-label">{item.label}</span>
            </button>
          ))}
        </div>
      )}

      {/* Групування — смуга вкладок wb-tabs у ряду фільтрів (перед чіпами). */}
      {grouping && (
        <div className="wb-tabs" role="group" aria-label={grouping.label ?? "Групування"}>
          {grouping.options.map((opt) => (
            <button
              key={opt.key}
              type="button"
              className={`wb-btn wb-tabs-btn${grouping.value === opt.key ? " wb-tabs-btn--active" : ""}`}
              onClick={() => grouping.onChange(opt.key)}
            >
              {opt.label}
            </button>
          ))}
        </div>
      )}

      {/* Чипи вибраного — своїм рядом під смугою: у ній місця немає (там пошук і
          клітинки), а знімати вибір треба там, де його видно. */}
      {chipList.length > 0 && (
        <div className="wb-tools-chips">
          {chipList.map((chip) => (
            <button
              key={chip.key}
              type="button"
              className="wb-chip wb-tools-chip"
              aria-label={chip.action}
              title={chip.action}
              onClick={chip.onClear}
            >
              <span className="wb-tools-chip-label">{chip.label}</span>
              <Icon name="close" size={12} />
            </button>
          ))}
        </div>
      )}

      {/* Рядок підказки з'являється лише тоді, коли є що сказати: скільки
          лишилось після пошуку й фільтрів. */}
      {narrowed && (
        <div className="wb-tools-summary">
          <span className="wb-text-muted">
            Знайдено {filtered.shown} із {filtered.total}
          </span>
        </div>
      )}

      {picker && (
        <MenuModal
          title={picker.label}
          items={pickerItems()}
          // Множинний вибір без рядка-пояснення читався б як одноразовий: не
          // видно, що теги з'єднуються через «і», а не «або».
          header={picker.hint ? <p className="wb-menu-hint">{picker.hint}</p> : undefined}
          onClose={() => setOpenPicker(null)}
        />
      )}
    </div>
  );
}
