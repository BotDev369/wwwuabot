/**
 * «Контакти» — довідник людей, яких власник знає й запрошує.
 *
 * Екран лише **зводить** те, що вже є: список, форму контакту й підсумкові
 * числа дає спільний `@wwwuabot/ui/contacts`, а пошук, сортування, фільтр,
 * групи й вигляд — спільний `@wwwuabot/ui/collection` (той самий кирпичик, що в
 * нотатках), дані — `useContacts`, а адреса й власник — ця оболонка.
 *
 * **Контакт — це запис із полями, а лінк — одне з них.** Контакт заводять без
 * лінка, а посилання складають тоді, коли його справді треба надіслати. Тому
 * «Додати контакт» питає ім'я, створює запис, **одразу складає лінк, кладе його
 * в буфер** і відкриває форму — дописати решту.
 *
 * **Рядок списку — акордеон**, як у нотатках: закритий показує ім'я з датою й
 * хто це на якому кроці, розкритий — етапи приєднання, лінк, дати й дії.
 * Правка живе у формі (`ContactSheet`), а не в рядку: поле в двох місцях
 * неминуче редагується в одному й читається в другому.
 *
 * **Шапка: назва, числа, «+».** Усе в одному рядку — за назвою знак із числом
 * (запрошені / у боті / на платформі), а останнім коло з «+»: воно єдина
 * акцентна пляма, і саме тому читається як головна дія без підпису
 * (`.wb-page-add`). Дія лишається видимою й при нулі контактів — нею заводять
 * першого, і порожній екран без неї був би глухим кутом.
 *
 * **Id не вписують — їх видно.** Свій Telegram-id власник не бачить ніде: його
 * бере сервер із підписаного `initData` при першому ж збереженні. Id людини
 * приходить від бота, коли вона відкрила `?start=<код>`, а другу дату
 * (платформу) ставить `api-dev`, коли вона зайшла в Mini App. Тому екран нічого
 * з цього не передає нагору — він це лише **показує**: запрошено → у боті → на
 * платформі.
 *
 * Заголовок екрана — **«Контакти»**: у шапці він читається разом зі знаками, і
 * довге слово відсувало б числа. Префікса «Мої» немає ніде в продукті — ні в
 * шапці, ні в меню, ні в футері: усе це відкривають зі свого профілю, тож
 * приналежність і так видно, а відсував префікс саме те слово, за яким пункт
 * упізнають.
 *
 * **Контакт заводять діалогом** — і з екрана, і з хабу «Створити»
 * (`useContactAdd`): «+» у пункті «Контакти» не веде сюди, а питає ім'я там
 * же й складає лінк. Намір із адреси (`?new=1`) лишається для власного «+»
 * екрана, і читається **один раз**: запис форми одразу знімається, бо форма
 * тут — діалог, а не стан адреси.
 *
 * Діалоги, буфер обміну й підтвердження живуть тут, а не в картці: це межі
 * оболонки (та сама межа, що в нотатках і панелі теми).
 *
 * Шлях власний (`/contacts`), а не `slug` рядка `scenarios`: список збирається
 * з даних людини (таблиця `contacts`), а не з `page_data` (docs/PROJECT_RULES.md §7).
 *
 * @module web-platform-dev/src/pages/ContactsPage
 */

import { useEffect, useRef, useState, type ReactElement } from "react";
import { Icon } from "@wwwuabot/shared";
import { sanitizeContactName, type Contact, type ContactInput } from "@wwwuabot/shared/contacts";
import { formatScreenText, screenText } from "@wwwuabot/shared/screens";
import { useScreenChrome } from "@wwwuabot/ui/nav";
import {
  ContactList,
  ContactSheet,
  ContactTotals,
  ContactsToolbar,
  DEFAULT_CONTACTS_VIEW,
  buildContactGroups,
  collectContactTags,
  filterContacts,
  foundContactTags,
  type ContactsView,
} from "@wwwuabot/ui/contacts";
import { useDialog } from "@wwwuabot/ui/dialog";
import { useCreateForm } from "@/app/useCreateForm";
import { useScreenTexts } from "./screen-texts/useScreenTexts";
import { useContacts } from "./useContacts";

const SCREEN_KEY = "contacts";

/** Скільки тримається «Скопійовано» на кнопці. */
const COPIED_MS = 2000;

/** Контакт, якого тільки завели: лінка немає, поля порожні, крім імені. */
function newContact(name: string): ContactInput {
  return { name, tags: [], notes: "" };
}

export function ContactsPage(): ReactElement {
  const { texts, ready } = useScreenTexts(SCREEN_KEY);
  useScreenChrome({ title: screenText(texts, "contacts.title") });
  const { contacts, loading, error, create, update, makeLink, remove } = useContacts();
  const dialog = useDialog();
  const [view, setView] = useState<ContactsView>(DEFAULT_CONTACTS_VIEW);
  // Розгорнуті рядки й відкрита форма — стан **екрана**, а не контакту: контакт
  // у списку лишається тим самим рядком, а форма лише показує його поля.
  const [openIds, setOpenIds] = useState<ReadonlySet<number>>(() => new Set());
  const [editingId, setEditingId] = useState<number | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  // Намір із адреси читається один раз, при появі екрана, — так само, як
  // номер розмови в «Повідомленнях».
  const form = useCreateForm();
  const asked = useRef(false);

  useEffect(() => {
    if (copiedId === null) return;
    const timer = setTimeout(() => setCopiedId(null), COPIED_MS);
    return () => clearTimeout(timer);
  }, [copiedId]);

  const visible = filterContacts(contacts, view);
  const groups = buildContactGroups(contacts, view);
  // Які теги знайшов поточний пошук чи фільтр — їх рядок виділяє акцентом.
  const found = foundContactTags(collectContactTags(contacts), view);
  // «Усі розгорнуті» — про те, що ВИДНО: шукати очима те, що відсіяли
  // фільтром, немає де, а перемикач мусить казати про поточний список.
  const allOpen = visible.length > 0 && visible.every((contact) => openIds.has(contact.id));
  const editing = contacts.find((contact) => contact.id === editingId) ?? null;
  const hasContacts = !loading && !error && contacts.length > 0;

  function toggleAll(): void {
    setOpenIds(allOpen ? new Set() : new Set(visible.map((contact) => contact.id)));
  }

  function toggleOne(id: number): void {
    setOpenIds((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  /**
   * Покласти лінк у буфер і позначити рядок.
   *
   * Повертає `false`, а не кидає: невдача буфера — не помилка дії, а привід
   * показати посилання текстом, і вирішує це той, хто кликав.
   */
  async function copyLink(contact: Contact): Promise<boolean> {
    if (!contact.deepLink) return false;
    try {
      await navigator.clipboard.writeText(contact.deepLink);
      setCopiedId(contact.id);
      return true;
    } catch {
      return false;
    }
  }

  /** Сказати вголос, чому лінка немає, — замість мовчазного «не спрацювало». */
  async function tellLinkFailure(contact: Contact, what: string): Promise<void> {
    await dialog.alert(
      contact.deepLink
        ? formatScreenText(texts, "contacts.copy.failed", { what })
        : screenText(texts, "contacts.copy.noLink"),
      { title: screenText(texts, "contacts.copy.title") },
    );
  }

  /**
   * Додавання контакту: ім'я питаємо діалогом (без нього список стає
   * стовпчиком безіменних карток), далі **одразу складаємо лінк і кладемо його
   * в буфер**, бо саме за цим сюди приходять, і відкриваємо форму — дописати
   * решту полів.
   *
   * Лінк саме **пробуємо** скласти, а не вважаємо обов'язковим: якщо ім'я бота
   * ще невідоме, контакт лишається без лінка, і кнопка в тілі рядка складе його
   * потім.
   */
  async function addContact(): Promise<void> {
    const answer = await dialog.prompt(screenText(texts, "contacts.add.prompt"), {
      title: screenText(texts, "contacts.add.promptTitle"),
      placeholder: screenText(texts, "contacts.add.placeholder"),
      validate: (value) =>
        sanitizeContactName(value) === "" ? screenText(texts, "contacts.add.emptyName") : null,
    });
    if (answer === null) return;

    try {
      const created = await create(newContact(sanitizeContactName(answer)));
      setOpenIds((prev) => new Set(prev).add(created.id));
      setEditingId(created.id);

      const linked = await makeLink(created.id);
      if (!(await copyLink(linked)))
        await tellLinkFailure(linked, screenText(texts, "contacts.copy.action"));
    } catch (e: unknown) {
      await dialog.alert(
        e instanceof Error ? e.message : screenText(texts, "contacts.add.failed"),
        { title: screenText(texts, "contacts.error.title") },
      );
    }
  }

  /* Намір із адреси — **один раз**, і вже коли він справді є: хаб кладе форму
     новим записом (розділ, тоді форма), тож у момент появи екрана наміру ще
     немає. Ефект без списку залежностей тому й доречний: захід контакту залежить
     від завантажених даних і діалогу, і повторне його виконання на кожну зміну
     стану відкривало б діалог знову. Сторожем від повтору стоїть прапорець. */
  useEffect(() => {
    if (!form.open || asked.current) return;
    asked.current = true;
    // Запис форми прибираємо: контакт заводять діалогом, а не формою в адресі.
    form.closeForm();
    void addContact();
  });

  /** Збереження форми: усі поля одразу, і назад до списку — там зміну видно. */
  async function saveContact(id: number, input: ContactInput): Promise<void> {
    try {
      await update(id, input);
      setEditingId(null);
    } catch (e: unknown) {
      await dialog.alert(
        e instanceof Error ? e.message : screenText(texts, "contacts.save.failed"),
        { title: screenText(texts, "contacts.error.title") },
      );
    }
  }

  /** Скласти лінк із тіла рядка: код новий, тож старий лінк перестає працювати. */
  async function createLink(id: number): Promise<void> {
    try {
      const linked = await makeLink(id);
      if (!(await copyLink(linked)))
        await tellLinkFailure(linked, screenText(texts, "contacts.copy.action"));
    } catch (e: unknown) {
      await dialog.alert(
        e instanceof Error ? e.message : screenText(texts, "contacts.link.failed"),
        { title: screenText(texts, "contacts.error.title") },
      );
    }
  }

  async function copyFromRow(contact: Contact): Promise<void> {
    if (await copyLink(contact)) return;
    await tellLinkFailure(contact, screenText(texts, "contacts.copy.action"));
  }

  async function deleteContact(contact: Contact): Promise<void> {
    const confirmed = await dialog.confirm(
      formatScreenText(texts, "contacts.delete.confirm", { name: contact.name }),
      {
        title: screenText(texts, "contacts.delete.title"),
        tone: "danger",
        confirmText: screenText(texts, "contacts.delete.confirmText"),
      },
    );
    if (!confirmed) return;

    try {
      await remove(contact.id);
      setEditingId(null);
      // Рядок прибираємо з розгорнутих: його вже немає, а id у стані лишився б
      // і «оживив» наступний контакт із тим самим номером.
      setOpenIds((prev) => {
        const next = new Set(prev);
        next.delete(contact.id);
        return next;
      });
    } catch (e: unknown) {
      await dialog.alert(
        e instanceof Error ? e.message : screenText(texts, "contacts.delete.failed"),
        { title: screenText(texts, "contacts.error.title") },
      );
    }
  }

  // Поки слів немає, екран не малює ні їх, ні заглушок: рядок у базі — джерело.
  if (!ready) return <div className="wb-page" />;

  return (
    <div className="wb-page">
      {/* Шапка, числа й смуга керування їдуть разом і лишаються на видноті
          (`.wb-page-sticky`): список довгий, і без цього і пошук, і числа
          зникали рівно тоді, коли вони потрібні. */}
      <div className="wb-page-sticky">
        {/* Один рядок: назва, числа, «+». Числа стоять **у ряд із назвою** —
            за ними приходять саме тоді, коли список довгий, а блок під шапкою
            відсував їх від заголовка рівно настільки, щоб не бачити разом. */}
        <div className="wb-page-head">
          {hasContacts && <ContactTotals contacts={contacts} />}

          {/* Дія — **коло зі знаком** у тому ж рядку, останнім: підпис забирав
              би рядок цілком, а «+» у шапці списку читається однозначно.
              Слово лишається в `aria-label` — без нього кнопка не має назви для
              того, хто не бачить знака. */}
          <button
            type="button"
            className="wb-btn wb-btn-primary wb-page-add"
            onClick={() => void addContact()}
            aria-label={screenText(texts, "contacts.add")}
          >
            <Icon name="plus" size={20} />
          </button>
        </div>

        {hasContacts && (
          <ContactsToolbar
            view={view}
            onChange={(patch) => setView((prev) => ({ ...prev, ...patch }))}
            tags={collectContactTags(contacts)}
            shown={visible.length}
            total={contacts.length}
            allOpen={allOpen}
            onToggleAll={toggleAll}
          />
        )}
      </div>

      {loading && (
        <div className="wb-empty">
          <div className="wb-skeleton" style={{ width: 160, height: 20 }} />
          <p className="wb-text-muted">{screenText(texts, "contacts.loading")}</p>
        </div>
      )}

      {!loading && error && (
        <div className="wb-empty">
          <span className="wb-empty-icon">
            <Icon name="warning" size={32} />
          </span>
          <p className="wb-text-red">{error}</p>
        </div>
      )}

      {!loading && !error && contacts.length === 0 && (
        <div className="wb-empty">
          <span className="wb-empty-icon">
            <Icon name="contact" size={32} />
          </span>
          <p className="wb-empty-text">{screenText(texts, "contacts.empty.title")}</p>
          {/* Кажемо, як контакт з'являється: без цього порожній екран —
              глухий кут. */}
          <p className="wb-empty-text">{screenText(texts, "contacts.empty.hint")}</p>
        </div>
      )}

      {hasContacts &&
        (groups.length > 0 ? (
          <ContactList
            groups={groups}
            found={found}
            openIds={[...openIds]}
            onToggle={toggleOne}
            onEdit={(contact) => setEditingId(contact.id)}
            onDelete={(contact) => void deleteContact(contact)}
            onMakeLink={(contact) => void createLink(contact.id)}
            onCopyLink={(contact) => void copyFromRow(contact)}
            copiedId={copiedId}
            collection={{ layout: view.layout, columns: view.columns }}
          />
        ) : (
          <div className="wb-empty">
            <span className="wb-empty-icon">
              <Icon name="search" size={32} />
            </span>
            <p className="wb-empty-text">{screenText(texts, "contacts.search.empty")}</p>
            <button
              type="button"
              className="wb-btn wb-btn-secondary"
              onClick={() => setView(DEFAULT_CONTACTS_VIEW)}
            >
              <Icon name="refresh" size={16} />
              {screenText(texts, "contacts.search.reset")}
            </button>
          </div>
        ))}

      {editing && (
        <ContactSheet
          // Форма читає поля при появі: `key` по контакту не дає їй показати
          // поля одного контакту, коли відкрили вже інший.
          key={editing.id}
          contact={editing}
          onSave={(input) => void saveContact(editing.id, input)}
          onClose={() => setEditingId(null)}
        />
      )}
    </div>
  );
}
