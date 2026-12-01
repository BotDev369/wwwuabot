/**
 * Оголошення спільноти — рядок `platform_pages` зі службовим `slug`
 * `community-home`: текст пише власник через `buildPageConfig`, а читає той
 * самий шаблон, тож форма й екран показують одне. `UNIQUE (tenant_id, slug)`
 * тримає по одному оголошенню на спільноту (`docs/COMMUNITIES.md`, P2).
 *
 * @module api-dev/src/services/community.service
 */

import { ensureTables } from "@wwwuabot/shared/database/ensure-tables";
import {
  COMMUNITY_HOME_SLUG,
  buildPageConfig,
  pageTemplate,
  readPageValues,
  type PageFieldValues,
} from "@wwwuabot/shared/pages";
import type { Env } from "../shared/types";

/** Шаблон, у каркасі якого стоять заголовок і текст оголошення. */
const TEMPLATE = pageTemplate("article");

/** Стеля поля — та сама, що на формі й у шаблоні, а не друга цифра. */
function limitOf(key: string): number {
  return TEMPLATE.fields.find((field) => field.key === key)?.max ?? 0;
}

/** Стеля оголошення: її читає і форма, і сервер. */
export const ANNOUNCEMENT_LIMITS = {
  title: limitOf("title"),
  body: limitOf("body"),
} as const;

/** Оголошення спільноти; `null` — власник ще нічого не писав. */
export interface Announcement {
  title: string;
  body: string;
  /** Коли востаннє правили — рядком бази, без перетворень. */
  updatedAt: string | null;
}

/** Рядок `platform_pages`, який читає цей сервіс. */
interface HomeRow {
  page_data: string | null;
  updated_at: string | null;
}

/** Що власник надіслав; порожнє поле — це намір прибрати його зі сторінки. */
export type AnnouncementValues = PageFieldValues;

/**
 * Чи влізе оголошення в стелю шаблону.
 *
 * Перевірка живе тут, а не в контролері: стеля належить шаблону, і друге її
 * число в контролері розійшлося б із першим.
 */
export function announcementFits(values: AnnouncementValues): boolean {
  return (
    (values.title ?? "").length <= ANNOUNCEMENT_LIMITS.title &&
    (values.body ?? "").length <= ANNOUNCEMENT_LIMITS.body
  );
}

/** Прочитати оголошення спільноти; падіння читання — не поломка екрана. */
export async function readAnnouncement(env: Env, tenantId: number): Promise<Announcement | null> {
  await ensureTables(env.DB, ["platform_pages"]);
  const row = await env.DB.prepare(
    `SELECT page_data, updated_at FROM platform_pages
      WHERE tenant_id = ? AND slug = ? AND is_active = 1`,
  )
    .bind(tenantId, COMMUNITY_HOME_SLUG)
    .first<HomeRow>();

  if (!row) return null;
  const values = readPageValues(TEMPLATE, parsePageData(row.page_data));
  const title = (values.title ?? "").trim();
  const body = (values.body ?? "").trim();
  // Порожній рядок у таблиці — те саме, що його немає: екран не має показувати
  // заголовок без тексту.
  if (!title && !body) return null;
  return { title, body, updatedAt: row.updated_at ?? null };
}

/**
 * Записати оголошення власника.
 *
 * `ON CONFLICT` тримає один рядок на спільноту: правий текст не плодить копій,
 * а `updated_at` — єдине місце, де видно «коли це написано».
 */
export async function saveAnnouncement(
  env: Env,
  tenantId: number,
  ownerId: number,
  values: AnnouncementValues,
): Promise<Announcement> {
  await ensureTables(env.DB, ["platform_pages"]);
  const clean: AnnouncementValues = {
    title: (values.title ?? "").trim(),
    body: (values.body ?? "").trim(),
  };
  const config = buildPageConfig(TEMPLATE, clean);

  await env.DB.prepare(
    `INSERT INTO platform_pages
        (tenant_id, slug, title, page_data, template_key, owner_id, is_public, is_active, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 0, 1, datetime('now'))
     ON CONFLICT(tenant_id, slug) DO UPDATE SET
        title = excluded.title,
        page_data = excluded.page_data,
        template_key = excluded.template_key,
        owner_id = excluded.owner_id,
        is_active = 1,
        updated_at = datetime('now')`,
  )
    .bind(
      tenantId,
      COMMUNITY_HOME_SLUG,
      clean.title ?? "",
      JSON.stringify(config),
      TEMPLATE.key,
      String(ownerId),
    )
    .run();

  return {
    title: clean.title ?? "",
    body: clean.body ?? "",
    updatedAt: new Date().toISOString(),
  };
}

/**
 * `page_data` як `PageConfig`; зіпсований рядок читається як порожній.
 *
 * Оголошення не варте падіння екрана: краще «власник ще не писав», ніж `500` на
 * головній спільноти.
 */
type PageData = Parameters<typeof readPageValues>[1];

function parsePageData(raw: string | null): PageData {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as PageData;
  } catch {
    return null;
  }
}
