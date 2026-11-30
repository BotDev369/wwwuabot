/**
 * Відмова для того, хто не запрошений.
 *
 * **Це не помилка, а відповідь.** Людина відкрила бота, до якого її не кликали:
 * сказати їй «сталася помилка» — значило б вигадати неправду, а промовчати —
 * лишити людину дивитись у порожнечу. Тому це окремий екран зі зрозумілим
 * текстом і без сценарію: контент сторінки тут недоречний, бо людина не має
 * жодного права його бачити.
 *
 * **Дія — на екрані.** «Написати адміну» живе inline-кнопкою під текстом: вона
 * малюється там, де видно, і не зникає разом із реплай-клавіатурою, якої в
 * боті немає.
 *
 * **Кнопки платформи тут не працюють.** Рядок екранів платформи (акаунт,
 * обране, Сервіси — ті самі, що в футері) веде в платформу, куди допуску все
 * одно немає, тож лишати його — обіцянка, яку ми не виконаємо.
 *
 * **Старий екран бота теж зникає.** Кнопка «Відкрити сторінку» — це `web_app`
 * прямо в повідомленні, тож лишати її значило б залишити старий екран із
 * кнопкою, яка веде в платформу. Допуск на платформі той самий, тож відкриття
 * нічого не дасть, але кнопка, яка обіцяє контент і не дає його, — це брехня в
 * інтерфейсі. Тому зносяться **усі** екрани, через які можна було прийти: той,
 * з якого прийшла кнопка (`callback_query.message`), і той, що бот надіслав
 * останнім (`users.message_id`). Telegram не дозволяє видаляти повідомлення
 * старші за 48 годин — це межа API, тоді лишається текст без кнопок, що вже
 * краще за кнопку.
 *
 * **Відмова не дублюється.** Повторний `/start` замінює попередній екран, а не
 * доліпить другий такий самий: `ctx.user.message_id` веде на неї саму.
 *
 * **Функція каже, чи вдалося показати відмову.** Виклик зносить повідомлення
 * людини (`/start`, діплінк) лише після `true`: знести його, не показавши
 * нічого, — це просто зникнути в чаті.
 *
 * @module bot-dev/src/modules/access/denied
 */

import type { AppContext } from "../../shared/types/env";
import { ACCESS_DENIED } from "../../shared/config/texts";
import { log } from "../../shared/utils/debug";
import { buildWriteButton } from "./contact/state";

/**
 * Показати відмову й дати людині кнопку зв'язку з адміном.
 *
 * `ctx.screen` навмисно **не** заповнюється: рендер екрана додав би до тексту
 * банер і кнопку «Відкрити сторінку», а це відмова, де сторінки немає.
 * Повідомлення надсилається напряму — так само, як текст помилки в `core/bot.ts`.
 */
export async function showAccessDenied(ctx: AppContext): Promise<boolean> {
  if (!ctx.chat?.id) return false;

  await deletePreviousScreens(ctx);

  try {
    const sent = await ctx.api.sendMessage(ctx.chat.id, ACCESS_DENIED, {
      reply_markup: buildWriteButton(),
    });

    // Відмова стає «поточним екраном»: наступна відмова замінить її, а не
    // доліпить другу таку саму. Те саме поле пише рендер сторінки.
    if (ctx.user) {
      ctx.user.message_id = sent.message_id;
      ctx.userDirty = true;
    }
    log("ACCESS", "denied | write button shown", { user_id: ctx.user?.user_id });
    // `true` — відмову показано, тож тепер можна знести те, що її викликало
    // (`/start` чи діплінк): людина бачить відповідь, а не порожнечу.
    return true;
  } catch (err) {
    // Відмова не надіслалась — контент все одно не показано, тож це не
    // відкриває нічого; лог лишається, бо мовчазно зникла б відмова.
    log("ACCESS", "failed to send denial", { error: String(err) });
    return false;
  }
}

/**
 * Знести екрани, з яких можна було прийти до платформи.
 *
 * Їх два, і це два різні номери: екран, з якого прийшла кнопка (Telegram
 * надсилає його в кожному `callback_query`), та останній екран бота, який
 * лежить у `users.message_id`. Обидва йдуть в один запит, бо видалення двох
 * повідомлень — це два платні виклики, а не «спробувати, поки не вийде».
 *
 * Помилка не критична: гірше за відсутність кнопки нічого немає, а відмова
 * вже надіслана.
 *
 * **`deleteMessages(chat_id, message_ids)` — саме так.** grammY приймає позиційні
 * аргументи, а не об'єкт: переданий об'єкт ішов у запит як `chat_id`, Telegram
 * відповідав 400, помилка ковталась — і жоден старий екран не зникав ніколи, тож
 * у чаті копилися «Цей бот — за запрошеннями».
 */
export async function deletePreviousScreens(ctx: AppContext): Promise<void> {
  const chatId = ctx.chat?.id;
  if (!chatId) return;

  const ids = new Set<number>();
  if (typeof ctx.user?.message_id === "number") ids.add(ctx.user.message_id);
  const callbackMessageId = ctx.callbackQuery?.message?.message_id;
  if (typeof callbackMessageId === "number") ids.add(callbackMessageId);
  if (ids.size === 0) return;

  try {
    await ctx.api.deleteMessages(chatId, [...ids]);
    log("ACCESS", "previous screens deleted", { ids: [...ids] });
  } catch (err) {
    log("ACCESS", "failed to delete previous screens", { error: String(err) });
  }
}
