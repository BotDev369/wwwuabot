/**
 * Page Builder — блок теми.
 *
 * Усі варіанти ведуть до одного вчинку — **явного вибору** з трьох тем:
 * «Палянична», «Світла», «Темна». Перемикача немає: станів три.
 *
 * @module packages/ui/src/blocks/ThemeBlock
 */
import type { BlockComponentProps } from "@wwwuabot/shared/types/page-config";
import { ThemeButton } from "@wwwuabot/shared";

export function ThemeBlock({ block }: BlockComponentProps) {
  const { variant = "modal", showLabel = true } = block.props as {
    variant?: "modal" | "toggle" | "compact";
    label?: string;
    showLabel?: boolean;
  };

  return (
    <div className="wb-block-theme">
      <ThemeButton compact={variant !== "modal" || !showLabel} />
    </div>
  );
}
