/**
 * Селект проєкту в шапці «Аналітики»: «усі» — типовий вибір, а проєкт звужує
 * зведення, список і таблицю. Список — із самих подій: проєкт без подій у
 * діапазоні не має що показати.
 *
 * @module web-admin-dev/src/pages/analytics/ProjectFilter
 */

import type { ReactElement } from "react";
import type { EventProjectSummary } from "@wwwuabot/shared/events";
import labels from "./analytics-labels.json";

export function ProjectFilter({
  value,
  projects,
  onChange,
}: {
  value: string | null;
  projects: readonly EventProjectSummary[];
  onChange: (key: string | null) => void;
}): ReactElement {
  const missing = value !== null && !projects.some((project) => project.key === value);

  return (
    <select
      aria-label={labels.tenantLabel}
      className="wb-select ana-tenant"
      title={labels.tenantLabel}
      value={value ?? ""}
      onChange={(event) => onChange(event.target.value || null)}
    >
      <option value="">{labels.allProjects}</option>
      {projects.map((project) => (
        <option key={project.key} value={project.key}>
          {project.name || project.key}
        </option>
      ))}
      {missing && (
        <option value={value}>
          {value} — {labels.missingProject}
        </option>
      )}
    </select>
  );
}
