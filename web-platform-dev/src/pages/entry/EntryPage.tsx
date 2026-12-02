/**
 * Головна — вітрина Skool Discover: смуга зі знаком продукту, «Відкрийте
 * спільноти», пошук, теги й сітка карток. Брендової обкладинки першим блоком
 * немає (розкладка — `docs/DESIGN_AGREED.md`, розділ 4а).
 *
 * @module web-platform-dev/src/pages/entry/EntryPage
 */

import type { ReactElement } from "react";
import { CommunitiesPage } from "@/pages/communities/CommunitiesPage";

export function EntryPage(): ReactElement {
  return <CommunitiesPage />;
}
