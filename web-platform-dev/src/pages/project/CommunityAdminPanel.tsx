/**
 * Панель власника на `/project`: оголошення спільноти й фічі, які він вмикає сам
 * (P2–P3). Текст звідси читають учасники на «Моєму дні»; перелік фіч — лише те,
 * що дозволяє платформа (`docs/FEATURES.md`).
 *
 * @module web-platform-dev/src/pages/project/CommunityAdminPanel
 */

import type { ReactElement } from "react";
import { SwitchRow } from "@wwwuabot/shared";
import labels from "./project-labels.json";
import { useCommunityAdmin } from "./useCommunityAdmin";

export function CommunityAdminPanel(): ReactElement {
  const admin = useCommunityAdmin({ failed: labels.failed, saved: labels.announcementSaved });

  return (
    <>
      <section className="wb-card">
        <div className="wb-card-header">
          <p className="wb-card-title">{labels.announcementTitle}</p>
        </div>
        <div className="wb-card-body">
          <p className="wb-text-muted">{labels.announcementHint}</p>

          <div className="wb-field">
            <label className="wb-label" htmlFor="community-announcement-title">
              {labels.announcementHeadline}
            </label>
            <input
              id="community-announcement-title"
              className="wb-input"
              type="text"
              maxLength={admin.limits.title}
              value={admin.title}
              disabled={admin.saving}
              onChange={(event) => admin.setTitle(event.target.value)}
            />
          </div>

          <div className="wb-field">
            <label className="wb-label" htmlFor="community-announcement-body">
              {labels.announcementBody}
            </label>
            <textarea
              id="community-announcement-body"
              className="wb-textarea"
              rows={5}
              maxLength={admin.limits.body}
              value={admin.body}
              disabled={admin.saving}
              onChange={(event) => admin.setBody(event.target.value)}
            />
            <p className="wb-field-hint">
              {labels.announcementCounter
                .replace("{used}", String(admin.body.length))
                .replace("{max}", String(admin.limits.body))}
            </p>
          </div>

          <button
            type="button"
            className="wb-btn wb-btn-primary"
            disabled={admin.saving}
            onClick={() => void admin.save()}
          >
            {admin.saving ? labels.announcementSaving : labels.announcementSave}
          </button>
          {admin.saved && <p className="wb-text-muted">{labels.announcementSaved}</p>}
        </div>
      </section>

      <section className="wb-card">
        <div className="wb-card-header">
          <p className="wb-card-title">{labels.featuresTitle}</p>
        </div>
        <div className="wb-card-body">
          <p className="wb-text-muted">{labels.featuresHint}</p>
          {admin.loading ? (
            <p className="wb-text-muted">{labels.loading}</p>
          ) : (
            <div className="wb-switch-group">
              {admin.features.map((feature) => (
                <SwitchRow
                  key={feature.key}
                  label={feature.title}
                  hint={feature.enabled ? labels.featureOn : labels.featureOff}
                  checked={feature.enabled}
                  disabled={admin.busyFeature === feature.key}
                  onToggle={(next) => void admin.toggleFeature(feature.key, next)}
                />
              ))}
            </div>
          )}
        </div>
      </section>
    </>
  );
}
