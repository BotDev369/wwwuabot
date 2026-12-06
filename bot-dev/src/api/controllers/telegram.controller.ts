import { webhookCallback } from "grammy";
import type { Env } from "../../shared/types/env";
import { createBot } from "../../core/bot";
import { handleWidgetQuery } from "../../core/widget-query";
import { claimUpdate, releaseUpdate } from "../webhook-updates";

interface TelegramUpdate {
  update_id?: number;
  widget_query?: { id: string };
}

export async function handleTelegramWebhook(request: Request, env: Env): Promise<Response> {
  if (env.SECRET_TOKEN) {
    if (request.headers.get("X-Telegram-Bot-Api-Secret-Token") !== env.SECRET_TOKEN) {
      return new Response("Unauthorized", { status: 401 });
    }
  }

  const body = await request.text();

  let update: TelegramUpdate | null = null;
  try {
    update = JSON.parse(body) as TelegramUpdate;
  } catch {
    // Не JSON — далі розбере grammY.
  }

  const updateId = typeof update?.update_id === "number" ? update.update_id : undefined;

  // Повтор того самого апдейта відсікаємо до роботи: обидва шляхи нижче мають
  // побічні ефекти.
  if (updateId !== undefined && !(await claimUpdate(env.DB, updateId))) {
    return new Response("OK", { status: 200 });
  }

  // grammY 1.46 не знає Bot API 10.4: тап у віджеті обробляємо до нього.
  if (update?.widget_query) {
    try {
      await handleWidgetQuery(env, update.widget_query as never);
    } catch (error) {
      // Знімаємо номер, інакше повтор після збою віджета вважався б дублем;
      // помилку віддаємо далі — не-200 змусить Telegram доставити ще раз.
      await releaseUpdate(env.DB, updateId);
      throw error;
    }
    return new Response("OK", { status: 200 });
  }

  const bot = createBot(env);
  const handleUpdate = webhookCallback(bot, "cloudflare-mod");

  try {
    return await handleUpdate(
      new Request(request.url, { method: "POST", headers: request.headers, body }),
    );
  } catch (error) {
    // Збій grammY теж не має з'їдати номер: повтор мусить обробити апдейт.
    await releaseUpdate(env.DB, updateId);
    console.error(
      JSON.stringify({
        level: "error",
        context: "webhook_fatal",
        message: String(error),
      }),
    );
    return new Response("OK", { status: 200 });
  }
}
