// @vitest-environment jsdom
/**
 * Вибір спільноти в браузері: один ключ, один заголовок і deep link, який
 * сильніший за запам'ятоване.
 *
 * @module web-platform-dev/src/layout/tenant-selection.test
 */

import { beforeEach, describe, expect, it } from "vitest";
import {
  adoptStartParamTenant,
  readTenantSelection,
  rememberTenantSelection,
  tenantSelectionHeaders,
} from "./tenant-selection";

interface TelegramGlobal {
  Telegram?: { WebApp?: { initData?: string } };
}

function setInitData(initData: string): void {
  (globalThis as TelegramGlobal).Telegram = { WebApp: { initData } };
}

beforeEach(() => {
  localStorage.clear();
  delete (globalThis as TelegramGlobal).Telegram;
});

describe("вибір спільноти", () => {
  it("доки вибору немає — немає ні ключа, ні заголовка", () => {
    expect(readTenantSelection()).toBeNull();
    expect(tenantSelectionHeaders()).toEqual({});
  });

  it("запам'ятований ключ їде заголовком", () => {
    rememberTenantSelection("shop-a");

    expect(readTenantSelection()).toBe("shop-a");
    expect(tenantSelectionHeaders()).toEqual({ "X-Tenant-Key": "shop-a" });
  });

  it("deep link сильніший за запам'ятований вибір", () => {
    rememberTenantSelection("old");
    setInitData(new URLSearchParams({ start_param: "p_herbs" }).toString());

    adoptStartParamTenant();

    expect(readTenantSelection()).toBe("herbs");
  });

  it("payload бота й порожній initData не чіпають вибір", () => {
    rememberTenantSelection("shop-a");
    setInitData(new URLSearchParams({ start_param: "inv-8f3k2q" }).toString());

    adoptStartParamTenant();

    expect(readTenantSelection()).toBe("shop-a");
  });

  it("поза Telegram вибір лишається як був", () => {
    rememberTenantSelection("shop-a");

    adoptStartParamTenant();

    expect(readTenantSelection()).toBe("shop-a");
  });
});
