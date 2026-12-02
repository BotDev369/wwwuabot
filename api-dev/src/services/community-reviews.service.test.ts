/**
 * Відгуки спільноти (P6): підпис автора з того, що є, середнє без відгуків і
 * запис, який править свій же рядок, а не додає другий.
 *
 * @module api-dev/src/services/community-reviews.service.test
 */

import { describe, expect, it } from "vitest";
import type { Env } from "../shared/types";
import { listReviews, reviewSummary, saveReview } from "./community-reviews.service";

interface Row {
  id: number;
  rating: number;
  body: string | null;
  created_at: string;
  first_name: string | null;
  last_name: string | null;
  username: string | null;
  platform_username: string | null;
  photo_url: string | null;
}

function makeEnv(options: { rows?: Row[]; average?: number | null; count?: number } = {}) {
  const captured: { sql: string; binds: unknown[] }[] = [];
  const db = {
    prepare: (sql: string) => {
      const record = { sql, binds: [] as unknown[] };
      captured.push(record);
      const statement = {
        bind: (...args: unknown[]) => {
          record.binds = args;
          return statement;
        },
        all: async () => ({ results: options.rows ?? [] }),
        first: async () => {
          if (/PRAGMA|table_info/i.test(sql)) return null;
          return { average: options.average ?? null, count: options.count ?? 0 };
        },
        run: async () => ({ success: true }),
      };
      return statement;
    },
  };
  return { env: { DB: db } as unknown as Env, captured };
}

describe("відгуки спільноти", () => {
  it("підписує автора ім'ям на платформі, далі Telegram-іменем, далі номером", async () => {
    const { env } = makeEnv({
      rows: [
        {
          id: 1,
          rating: 5,
          body: "Найкращі маршрути.",
          created_at: "2026-11-02 09:00:00",
          first_name: "Оксана",
          last_name: "Петренко",
          username: "oksanka",
          platform_username: null,
          photo_url: "",
        },
        {
          id: 2,
          rating: 4,
          body: "",
          created_at: "2026-10-02 09:00:00",
          first_name: "Ігор",
          last_name: null,
          username: "ihor",
          platform_username: "karas",
          photo_url: "/media/a.jpg",
        },
      ],
    });

    const reviews = await listReviews(env, 7);

    expect(reviews[0].author.name).toBe("Оксана Петренко");
    expect(reviews[0].body).toBe("Найкращі маршрути.");
    expect(reviews[1].author.name).toBe("karas");
    expect(reviews[1].author.photo).toBe("/media/a.jpg");
  });

  it("без відгуків середнього немає, а не нуль", async () => {
    const { env } = makeEnv({ average: null, count: 0 });

    await expect(reviewSummary(env, 7)).resolves.toEqual({ average: null, count: 0 });
  });

  it("середнє бере з відгуків, коли вони є", async () => {
    const { env } = makeEnv({ average: 4.7, count: 3 });

    await expect(reviewSummary(env, 7)).resolves.toEqual({ average: 4.7, count: 3 });
  });

  it("запис іде в upsert, щоб повторний дотик правив свій відгук", async () => {
    const { env, captured } = makeEnv();

    await saveReview(env, 7, 777, 4, "Добре");

    const upsert = captured.find((item) => /INSERT INTO community_reviews/.test(item.sql));
    expect(upsert?.sql).toMatch(/ON CONFLICT \(tenant_id, user_id\)/);
    expect(upsert?.binds).toEqual([7, 777, 4, "Добре"]);
  });
});
