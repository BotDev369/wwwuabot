/**
 * Page Builder — Theme Toggle Block.
 *
 * Блок лишився заради сумісності сценаріїв, але показує **явний вибір** теми:
 * «Палянична», «Світла», «Темна» — списком, як і в сайдбарі.
 *
 * @module packages/ui/src/blocks/ThemeToggleBlock
 */

import type { BlockComponentProps } from "@wwwuabot/shared/types/page-config";
import { ThemeButton } from "@wwwuabot/shared";

export function ThemeToggleBlock(_props: BlockComponentProps) {
  return (
    <div className="wb-block-theme-toggle">
      <ThemeButton />
    </div>
  );
}
