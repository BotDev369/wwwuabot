/**
 * Акаунт — дані людини: те, що про неї знає платформа, і те, що віддав Telegram.
 *
 * Живуть вони окремо за двома розділами:
 * **Платформа** (ім'я, обране тут, і фото, яке людина поставить) та **Telegram**
 * (усе, що віддав Telegram, як є). Один суцільний список змішував їх, і людина
 * не могла зрозуміти, що з цього можна змінити, а що ні.
 *
 * **Розділи — вкладки на всю ширину, з підписами.** Сегмент у шапці тут не
 * підходить: там він ділить місце із заголовком і мусить читатись знаками, а ці
 * два розділи обирають **за словом** — «Платформа» й «Телеграм» не вгадуються
 * зі знака. Тому кирпичик інший (`.wb-tabs*`), хоч обидва й перемикачі.
 *
 * **Смугу рендерить спільний `Tabs`.** Той самий кирпичик стоїть і на сторінках:
 * дві смуги, написані окремо, розійшлися б першою ж правкою.
 *
 * **Пояснень немає навмисно.** Підпис поля й значення вже кажуть усе потрібне;
 * абзац про те, що «саме його вживає система», був текстом для нас, а не для
 * людини. Єдине, що лишається сказати словами, — те, чого людина не бачить:
 * чому Telegram-дані незмінні й де буде своє фото.
 *
 * @module web-platform-dev/src/pages/ProfileAccountPage
 */

import { useState, type ReactElement } from "react";
import { Icon } from "@wwwuabot/shared";
import { Tabs, tabId, tabPanelId } from "@wwwuabot/ui/tabs";
import { useScreenChrome } from "@wwwuabot/ui/nav";
import { ACCOUNT_TABS, DEFAULT_ACCOUNT_TAB, type AccountTab } from "./account-tabs";
import { AccountPlatformSection } from "./AccountPlatformSection";
import { AccountProjectSection } from "./AccountProjectSection";
import { AccountTelegramSection } from "./AccountTelegramSection";
import { useProfile } from "./useProfile";

export function ProfileAccountPage(): ReactElement {
  useScreenChrome({ title: "Акаунт" });
  const { profile, loading, error, saveUsername, saveAbout, saveVisibility } = useProfile();
  const [tab, setTab] = useState<AccountTab>(DEFAULT_ACCOUNT_TAB);

  return (
    <div className="wb-page">
      {loading && (
        <div className="wb-empty">
          <div className="wb-skeleton" style={{ width: 160, height: 20 }} />
          <p className="wb-text-muted">Завантаження акаунта…</p>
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

      {profile && !loading && !error && (
        <>
          {/* Розділи — двома рівними половинами рядка: обидва видно одразу, і
              планка пальця в кожного своя. Смугу складає спільний кирпичик. */}
          <Tabs options={ACCOUNT_TABS} value={tab} onChange={setTab} label="Розділи акаунта" />

          {/* Розділ без власного класу: його малюють картки всередині, а
              обгортка лише каже, котра вкладка зараз відкрита. */}
          <div id={tabPanelId(tab)} role="tabpanel" aria-labelledby={tabId(tab)}>
            {tab === "platform" ? (
              <AccountPlatformSection
                user={profile}
                onChangeUsername={saveUsername}
                onChangeAbout={saveAbout}
              />
            ) : (
              <AccountTelegramSection user={profile} onChangeVisibility={saveVisibility} />
            )}
          </div>

          <AccountProjectSection />
        </>
      )}
    </div>
  );
}
