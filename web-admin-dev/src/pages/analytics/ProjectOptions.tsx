/**
 * Варіанти селекта проєкту: «усі» й кожен активний проєкт, зокрема порожній.
 * Нуль подій — це стан простору, а не привід ховати його зі списку.
 *
 * @module web-admin-dev/src/pages/analytics/ProjectOptions
 */

import type { ReactElement } from "react";
import type { EventProjectSummary } from "@wwwuabot/shared/events";
import labels from "./analytics-labels.json";

export function ProjectOptions({
  projects,
  missing = null,
}: {
  projects: readonly EventProjectSummary[];
  /** Ключ, якого немає серед активних проєктів: показуємо, але з підписом. */
  missing?: string | null;
}): ReactElement {
  return (
    <>
      <option value="">{labels.allProjects}</option>
      {projects.map((project) => (
        <option key={project.key} value={project.key}>
          {project.total === 0
            ? `${project.name || project.key} — ${labels.noEvents}`
            : project.name || project.key}
        </option>
      ))}
      {missing && (
        <option value={missing}>
          {missing} — {labels.missingProject}
        </option>
      )}
    </>
  );
}
