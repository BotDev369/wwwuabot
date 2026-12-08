/**
 * Cloudflare REST helpers for the knowledge base scripts.
 *
 * `wrangler` is not installed in this checkout and the Freebuff integration is
 * read-only, so `scripts/kb*.mjs` talk to the REST API with `CLOUDFLARE_API_TOKEN`.
 * Account and token come from the environment only — never from a file in `kb/`.
 *
 * @module scripts/lib/kb
 */

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
export const D1_NAME = "wwwuabot-kb-db";
export const BUCKET = "wwwuabot-kb";
export const WORKER = "kb";

const API = "https://api.cloudflare.com/client/v4";

function accountId() {
  const id = process.env.CLOUDFLARE_ACCOUNT_ID;
  if (!id) throw new Error("CLOUDFLARE_ACCOUNT_ID не заданий в оточенні");
  return id;
}

function apiToken() {
  const token = process.env.CLOUDFLARE_API_TOKEN;
  if (!token) throw new Error("CLOUDFLARE_API_TOKEN не заданий в оточенні");
  return token;
}

/** `GET`/`POST`/`PUT` на `/accounts/<id><path>`; кидає з тілом помилки, а не «undefined». */
export async function cf(path, init = {}) {
  const res = await fetch(`${API}/accounts/${accountId()}${path}`, {
    ...init,
    headers: { authorization: `Bearer ${apiToken()}`, ...(init.headers ?? {}) },
  });
  const text = await res.text();
  let data = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { raw: text.slice(0, 300) };
  }
  if (!res.ok || data.success === false) {
    const detail = data.errors ? JSON.stringify(data.errors) : JSON.stringify(data);
    throw new Error(`${init.method ?? "GET"} ${path} → ${res.status} ${detail}`);
  }
  return data.result;
}

const databaseIds = new Map();

/**
 * D1 id за іменем: ім'я читається, uuid — ні, тож у коді тримаємо ім'я.
 * `KB_D1_NAME` перемикає ціль — так відновлення зі знімка перевіряється на
 * порожній тимчасовій базі, не торкаючись робочої.
 */
export async function d1DatabaseId(name = process.env.KB_D1_NAME || D1_NAME) {
  if (databaseIds.has(name)) return databaseIds.get(name);
  const databases = await cf("/d1/database");
  const found = databases.find((database) => database.name === name);
  if (!found) throw new Error(`Бази D1 «${name}» немає в акаунті`);
  databaseIds.set(name, found.uuid);
  return found.uuid;
}

/**
 * Один SQL-запит; повертає `results` першого результату.
 * `name` — щоб одна перевірка порівнювала дві бази в одному процесі (`kb-verify`).
 */
export async function d1(sql, params = [], name = process.env.KB_D1_NAME || D1_NAME) {
  const id = await d1DatabaseId(name);
  const result = await cf(`/d1/database/${id}/query`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ sql, params }),
  });
  const first = Array.isArray(result) ? result[0] : result;
  if (first && first.success === false) throw new Error(`D1: ${JSON.stringify(first)}`);
  return first?.results ?? [];
}

export async function r2Put(key, body, contentType = "application/json; charset=utf-8") {
  return cf(`/r2/buckets/${BUCKET}/objects/${key}`, {
    method: "PUT",
    headers: { "content-type": contentType },
    body,
  });
}

export async function r2Get(key) {
  const res = await fetch(`${API}/accounts/${accountId()}/r2/buckets/${BUCKET}/objects/${key}`, {
    headers: { authorization: `Bearer ${apiToken()}` },
  });
  if (!res.ok) throw new Error(`R2 GET ${key} → ${res.status}`);
  return res.text();
}

/** Локальний конфіг `kb`: URL воркера й токен. Поза git (`.local/` ігнорується). */
export function readKbEnv() {
  const file = join(ROOT, ".local", "kb.env");
  const values = {};
  try {
    for (const line of readFileSync(file, "utf8").split("\n")) {
      const match = line.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/);
      if (match) values[match[1]] = match[2];
    }
  } catch {
    // Файлу може не бути: тоді беруться змінні оточення.
  }
  return {
    url: (process.env.KB_URL ?? values.KB_URL ?? "").replace(/\/+$/, ""),
    token: process.env.KB_TOKEN ?? values.KB_TOKEN ?? "",
  };
}

export const isoNow = () => new Date().toISOString().replace(/\.\d+Z$/, "Z");
