/**
 * Службові адреси: оголошення спільноти не є контентом.
 *
 * @module packages/shared/src/pages/service-pages.test
 */

import { describe, expect, it } from "vitest";
import { COMMUNITY_HOME_SLUG, SERVICE_PAGE_SLUGS, isServicePageSlug } from "./service-pages";

describe("службові сторінки", () => {
  it("оголошення спільноти — службова адреса", () => {
    expect(COMMUNITY_HOME_SLUG).toBe("community-home");
    expect(SERVICE_PAGE_SLUGS).toContain(COMMUNITY_HOME_SLUG);
    expect(isServicePageSlug("community-home")).toBe(true);
  });

  it("звичайна адреса сторінки лишається контентом", () => {
    expect(isServicePageSlug("pro-mene")).toBe(false);
    expect(isServicePageSlug("")).toBe(false);
    expect(isServicePageSlug("community-home-2")).toBe(false);
  });
});
