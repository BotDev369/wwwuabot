/**
 * Режим «Проєкти»: спершу активність кожного проєкту, потім — люди вибраного
 * й останнє місце кожного («зараз тут» чи «спинилась»). Питання одне, тому
 * два стани живуть в одному режимі, а не в новому екрані.
 *
 * @module web-admin-dev/src/pages/analytics/ProjectsView
 */

import type { ReactElement } from "react";
import { Icon } from "@wwwuabot/shared";
import { formatPreciseStamp } from "@wwwuabot/shared/utils/datetime";
import type { EventPlace, EventProjectSummary } from "@wwwuabot/shared/events";
import labels from "./analytics-labels.json";
import {
  eventRowOf,
  fillLabel,
  placeFreshness,
  userLabel,
  type PlaceFreshness,
} from "./analytics-view";

const FRESH_LABELS: Record<PlaceFreshness, string> = {
  now: labels.freshNow,
  recent: labels.freshRecent,
  stopped: labels.freshStopped,
  unknown: labels.freshUnknown,
};

const FRESH_HINTS: Record<PlaceFreshness, string> = {
  now: labels.freshNowHint,
  recent: labels.freshRecentHint,
  stopped: labels.freshStoppedHint,
  unknown: labels.freshUnknownHint,
};

/** Список проєктів: назва, люди, події й коли там були востаннє. */
function ProjectList({
  projects,
  onOpen,
}: {
  projects: readonly EventProjectSummary[];
  onOpen: (key: string) => void;
}): ReactElement {
  if (projects.length === 0) return <p className="ana-empty">{labels.projectsEmpty}</p>;

  return (
    <ul className="ana-projects">
      {projects.map((project) => (
        <li className="ana-project" key={project.tenantId}>
          <button
            type="button"
            className="ana-project-head"
            onClick={() => onOpen(project.key)}
            title={labels.openProject}
          >
            <span className="ana-project-name">{project.name || project.key}</span>
            <span className="ana-project-meta">
              {project.users} {labels.people} · {project.total} {labels.events}
            </span>
            <time className="ana-project-time" dateTime={project.lastAt ?? undefined}>
              {project.lastAt
                ? formatPreciseStamp(project.lastAt)
                : project.total === 0
                  ? labels.noEvents
                  : labels.noTime}
            </time>
            <Icon name="chevron-right" size={16} />
          </button>
        </li>
      ))}
    </ul>
  );
}

/** Люди проєкту: хто, де спинився, коли й наскільки це свіжо. */
function PlaceList({
  places,
  placesTotal,
  onBack,
  now,
}: {
  places: readonly EventPlace[];
  placesTotal: number;
  onBack: () => void;
  now: number;
}): ReactElement {
  return (
    <div className="ana-places">
      <button type="button" className="wb-btn wb-btn-secondary ana-back" onClick={onBack}>
        <Icon name="chevron-right" size={16} />
        <span>{labels.back}</span>
      </button>

      {places.length === 0 ? (
        <p className="ana-empty">{labels.placesEmpty}</p>
      ) : (
        <ul className="ana-place-list">
          {places.map((place) => {
            const row = eventRowOf(place);
            const fresh = placeFreshness(place.lastAt, now);
            return (
              <li className="ana-place" key={place.userId}>
                <span
                  className={`ana-fresh ana-fresh--${fresh}`}
                  title={FRESH_HINTS[fresh]}
                  aria-label={FRESH_LABELS[fresh]}
                >
                  {FRESH_LABELS[fresh]}
                </span>
                <span className="ana-place-body">
                  <span className="ana-place-user">{userLabel(place)}</span>
                  <span className="ana-place-where">
                    {row.title}
                    {row.details ? ` · ${row.details}` : ""}
                  </span>
                </span>
                <time className="ana-place-time" dateTime={place.lastAt}>
                  {formatPreciseStamp(place.lastAt)}
                </time>
              </li>
            );
          })}
        </ul>
      )}
      {places.length < placesTotal && (
        <p className="ana-note">
          {fillLabel(labels.placesShown, { shown: places.length, total: placesTotal })}
        </p>
      )}
    </div>
  );
}

export function ProjectsView({
  projects,
  places,
  placesTotal,
  now,
  tenantKey,
  onOpen,
  onBack,
}: {
  projects: readonly EventProjectSummary[];
  places: readonly EventPlace[];
  placesTotal: number;
  now: number;
  tenantKey: string | null;
  onOpen: (key: string) => void;
  onBack: () => void;
}): ReactElement {
  if (tenantKey === null) return <ProjectList projects={projects} onOpen={onOpen} />;

  return (
    <>
      <p className="ana-project-current">
        {projects.find((project) => project.key === tenantKey)?.name ?? tenantKey}
      </p>
      <PlaceList places={places} placesTotal={placesTotal} onBack={onBack} now={now} />
    </>
  );
}
