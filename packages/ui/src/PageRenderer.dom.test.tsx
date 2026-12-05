// @vitest-environment jsdom
/**
 * Меню сторінки без хедера застосунку: бургер відкриває сайдбар, Escape і
 * посилання всередині його закривають — інакше меню лишалось би поверх екрана.
 *
 * @module packages/ui/src/PageRenderer.dom.test
 */

import { registerAllBlocks } from "./blocks";
registerAllBlocks();

import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { PageRenderer } from "./PageRenderer";
import type { BlockContext, PageConfig } from "@wwwuabot/shared/types/page-config";

const context: BlockContext = { slug: "test", title: "Test Page", photoUrl: null };

function page(extra: Partial<PageConfig> = {}): PageConfig {
  return {
    version: 1,
    zones: {
      sidebar: [
        { id: "b1", type: "nav", order: 0, props: { items: [{ text: "Link 1", url: "#one" }] } },
      ],
      header: [],
      main: [{ id: "b2", type: "text", order: 0, props: { content: "Hello" } }],
      footer: [],
    },
    ...extra,
  };
}

function open() {
  const aside = document.querySelector(".page-zone--sidebar");
  return aside?.classList.contains("app-drawer--open") ?? false;
}

describe("PageRenderer — меню сторінки", () => {
  it("відкриває сайдбар бургером і закриває Escape", () => {
    render(<PageRenderer config={page()} context={context} />);

    fireEvent.click(screen.getByLabelText("Меню сторінки"));
    expect(open()).toBe(true);
    expect(document.querySelector(".app-drawer-overlay")).not.toBeNull();

    fireEvent.keyDown(window, { key: "Escape" });
    expect(open()).toBe(false);
    expect(document.querySelector(".app-drawer-overlay")).toBeNull();
  });

  it("закриває сайдбар кліком на посилання всередині", () => {
    render(<PageRenderer config={page()} context={context} />);

    fireEvent.click(screen.getByLabelText("Меню сторінки"));
    fireEvent.click(screen.getByText("Link 1"));
    expect(open()).toBe(false);
  });

  it("малює мітки зон, коли їх просять", () => {
    render(<PageRenderer config={page()} context={context} showZoneLabels />);
    expect(screen.getByText("Sidebar")).toBeTruthy();
    expect(screen.getByText("Main")).toBeTruthy();
  });
});
