/**
 * Проєкт за проханням у чаті: екран із дією замість відмови.
 *
 * Кнопка робить ту саму дію, що й «Запросити доступ» на платформі — рядок
 * `access_requests` із проєктом; повтор не плодить дублів, а схвалене прохання
 * відкриває проєкт тут само (`open-project` показує роутер).
 * @module bot-dev/src/modules/access/tenant-request
 */

import { requestProjectAccess } from "@wwwuabot/shared/access-requests/project";
import { accessRequestOwnerText } from "@wwwuabot/shared/access-requests";
import {
  isTenantMember,
  listTenantOwnerIds,
  readTenantById,
} from "@wwwuabot/shared/database/tenants";
import { TENANT_REQUEST } from "../../shared/config/texts";
import { log } from "../../shared/utils/debug";
import { rememberTenant, type BotTenant } from "../../shared/tenant-context";
import type { AppContext } from "../../shared/types/env";
import { deletePreviousScreens } from "./denied";

/** Префікс callback: `tjoin:<tenant_id>`. */
export const TENANT_REQUEST_PREFIX = "tjoin:";

/** Що робити роутеру після кнопки: відкрити проєкт чи лишити показаний стан. */
export type TenantRequestOutcome = "open-project" | "shown";

/** Показати прохання: назва проєкту, коротке пояснення й одна кнопка. */
export async function showTenantRequest(ctx: AppContext, tenant: BotTenant): Promise<boolean> {
  if (!ctx.chat?.id) return false;
  await deletePreviousScreens(ctx);

  try {
    const sent = await ctx.api.sendMessage(ctx.chat.id, TENANT_REQUEST.ask(tenant.name), {
      reply_markup: {
        inline_keyboard: [
          [{ text: TENANT_REQUEST.button, callback_data: `${TENANT_REQUEST_PREFIX}${tenant.id}` }],
        ],
      },
    });
    if (ctx.user) {
      ctx.user.message_id = sent.message_id;
      ctx.userDirty = true;
    }
    log("ACCESS", "tenant request shown", { tenant_id: tenant.id, user_id: ctx.user?.user_id });
    return true;
  } catch (err) {
    log("ACCESS", "failed to show tenant request", { error: String(err) });
    return false;
  }
}

/**
 * Натиснута кнопка прохання: створити прохання або відкрити проєкт, якщо вже
 * схвалено.
 */
export async function handleTenantRequestCallback(
  ctx: AppContext,
): Promise<TenantRequestOutcome | null> {
  const data = ctx.callbackQuery?.data ?? "";
  if (!data.startsWith(TENANT_REQUEST_PREFIX)) return null;

  const tenantId = Number(data.slice(TENANT_REQUEST_PREFIX.length));
  const userId = ctx.user?.user_id;
  const chatId = ctx.chat?.id;
  if (!Number.isInteger(tenantId) || userId === undefined || !chatId) return null;

  await ctx.api.answerCallbackQuery(ctx.callbackQuery!.id).catch(() => undefined);

  const tenant = await readTenantById(ctx.env.DB, tenantId);
  if (!tenant || tenant.status !== "active") {
    await say(ctx, TENANT_REQUEST.gone);
    return "shown";
  }

  if (await isTenantMember(ctx.env.DB, tenantId, userId)) {
    await rememberTenant(ctx.env, userId, tenantId);
    if (ctx.user) {
      ctx.user.tenant_id = tenantId;
      ctx.userDirty = true;
    }
    await deletePreviousScreens(ctx);
    return "open-project";
  }

  try {
    const requested = await requestProjectAccess(ctx.env.DB, userId, tenantId);
    // Прохання з чату теж мусить дійти до власника проєкту, а не лише лягти в
    // панель (BACKLOG #15): адресати — рядки `tenant_members.role = 'owner'`.
    if (requested.created) {
      const ownerIds = await listTenantOwnerIds(ctx.env.DB, tenantId);
      for (const ownerId of ownerIds) {
        await ctx.api
          .sendMessage(ownerId, accessRequestOwnerText(tenant.name))
          .catch((err) => log("ACCESS", "tenant owner notify failed", { error: String(err) }));
      }
    }
    await say(ctx, requested.created ? TENANT_REQUEST.created : TENANT_REQUEST.pending);
    log("ACCESS", "tenant request saved", {
      tenant_id: tenantId,
      user_id: userId,
      created: requested.created,
    });
  } catch (err) {
    // Мовчати не можна: людина натиснула кнопку й мусить знати, що прохання не
    // пішло — інакше вона чекатиме схвалення, якого ніхто не бачить.
    log("ACCESS", "tenant request failed", { error: String(err) });
    await say(ctx, TENANT_REQUEST.failed);
  }
  return "shown";
}

/** Замінити екран із кнопкою відповіддю; не вдалося — надіслати новим. */
async function say(ctx: AppContext, text: string): Promise<void> {
  const chatId = ctx.chat?.id;
  if (!chatId) return;
  const messageId = ctx.callbackQuery?.message?.message_id;
  if (messageId) {
    try {
      await ctx.api.editMessageText(chatId, messageId, text);
      return;
    } catch {
      // Telegram не дає правити старе повідомлення — тоді нове, а не тиша.
    }
  }
  await ctx.api.sendMessage(chatId, text).catch(() => undefined);
}
