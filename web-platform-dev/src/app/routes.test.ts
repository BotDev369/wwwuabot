/**
 * Намір створити — чисті функції навколо нього й **одне правило про те, як
 * закривається форма**.
 *
 * Ламається тут усе мовчки. `withCreateIntent` з `?` замість `&` робить другий
 * параметр частиною першого — і замість форми відкривається список;
 * `withoutCreateIntent`, який чистить усі параметри, прибирає разом із наміром і
 * розділ дошки — і замість оголошень відкривається стрічка людей. Позначка
 * `CREATE_FORM_STATE` — це єдине, чим закриття форми знає, що під нею стоїть
 * розділ: без неї «назад» виводило б людину з продукту. А екран, який відкриває
 * форму не хуком, тримає її у локальному стані — і тоді «назад» не закриває
 * форму, а виходить зі **сторінки** (саме це й було дефектом).
 *
 * Останнє не видно ні в компіляторі, ні на око, тож сторож читає вихідні файли
 * екранів — так само, як `chrome.test.ts` читає CSS.
 *
 * @module web-platform-dev/src/app/routes.test
 */

/// <reference types="node" />

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  CREATE_FORM_STATE,
  isCreateFormEntry,
  readCreateIntent,
  withCreateIntent,
  withoutCreateIntent,
} from "./routes";

const REPO_ROOT = fileURLToPath(new URL("../../../", import.meta.url));

/** Екрани, які вміють створювати й відкривають свою форму за `?new=1`. */
const FORM_SCREENS = [
  "web-platform-dev/src/pages/NotesPage.tsx",
  "web-platform-dev/src/pages/ContactsPage.tsx",
  "web-platform-dev/src/pages/AdsPage.tsx",
  "web-platform-dev/src/pages/MessagesPage.tsx",
];

describe("вхід у продукт", () => {
  const router = readFileSync(join(REPO_ROOT, "web-platform-dev/src/app/router.tsx"), "utf8");
  const screens = readFileSync(
    join(REPO_ROOT, "web-platform-dev/src/app/screen-routes.tsx"),
    "utf8",
  );
  const registry = readFileSync(
    join(REPO_ROOT, "packages/shared/src/screens/registry.json"),
    "utf8",
  );

  it("корінь — обкладинка з вітриною спільнот, а не день і не акаунт", () => {
    // Маршрути будуються з реєстру: елемент входу стоїть окремо від карти ключів.
    expect(router).toContain("ENTRY_ELEMENT");
    expect(screens).toContain("<EntryPage />");
    // «Мій день» — екран усередині продукту, зі своєю адресою.
    expect(registry).toContain('"path": "/day"');
    expect(screens).toContain("<MyDayPage />");
    // Редирект з кореня з'їдав історію: «Назад» із першого екрана не мав куди йти.
    expect(router).not.toContain("<Navigate to={ACCOUNT_PATH}");
  });

  it("акаунт і замовлення — власні маршрути, а не рядок контенту", () => {
    expect(registry).toContain('"path": "/account"');
    expect(registry).toContain('"path": "/orders"');
    expect(screens).toContain("<ProfileAccountPage />");
    expect(screens).toContain("<ProfileOrdersPage />");
  });

  it("⛔ хабу профілю немає — ні сторінки, ні адреси", () => {
    expect(router).not.toContain("PROFILE");
    expect(router).not.toContain("/profile");
  });
});

describe("намір створити в адресі", () => {
  it("читається лише як `1`", () => {
    expect(readCreateIntent(new URLSearchParams("new=1"))).toBe(true);
    // Порожнє значення — це не «так»: адреса без значення нічого не просить.
    expect(readCreateIntent(new URLSearchParams("new="))).toBe(false);
    expect(readCreateIntent(new URLSearchParams("new=0"))).toBe(false);
    expect(readCreateIntent(new URLSearchParams("tab=ads"))).toBe(false);
  });

  it("додається до адреси, не ламаючи її власних параметрів", () => {
    expect(withCreateIntent("/notes")).toBe("/notes?new=1");
    // `?` замість `&` зробив би `new` частиною власного параметра адреси — і
    // замість форми відкривався б список.
    expect(withCreateIntent("/messages?peer=5")).toBe("/messages?peer=5&new=1");
  });

  it("знімається рівно один, а не разом із рештою", () => {
    expect(withoutCreateIntent("/notes?new=1")).toBe("/notes");
    // Власний параметр адреси лишається на місці: інакше закрита форма
    // викидала б людину з відкритої розмови.
    expect(withoutCreateIntent("/messages?peer=5&new=1")).toBe("/messages?peer=5");
  });

  it("доданий і знятий намір дають ту саму адресу", () => {
    for (const path of ["/notes", "/contacts", "/messages", "/messages?peer=5"]) {
      expect(withoutCreateIntent(withCreateIntent(path)), path).toBe(path);
    }
  });

  it("позначку має лише запис форми — і лише він дозволяє крок назад", () => {
    // Позначку кладе `useCreateForm.openForm` — тобто вхід у створення з екрана.
    expect(isCreateFormEntry(CREATE_FORM_STATE)).toBe(true);
    // Чужий `state` (або його відсутність) — це не запис форми: під нею розділу
    // немає, і «назад» звідти виводить із продукту.
    expect(isCreateFormEntry(undefined)).toBe(false);
    expect(isCreateFormEntry(null)).toBe(false);
    expect(isCreateFormEntry({})).toBe(false);
    expect(isCreateFormEntry({ createForm: false })).toBe(false);
    expect(isCreateFormEntry("createForm")).toBe(false);
  });
});

describe("форму відкриває й закриває хук, а не прапорець у стані екрана", () => {
  for (const file of FORM_SCREENS) {
    it(`${file} тримає форму в адресі`, () => {
      const source = readFileSync(join(REPO_ROOT, file), "utf8");

      expect(source, file).toContain("useCreateForm");
      // Локальний `open` не закривається «назад»: адреса змінюється, а стан — ні,
      // тож людина виходить зі сторінки, а форма лишається висіти над нею.
      expect(source, file).not.toContain("readCreateIntent");
    });
  }
});
