/**
 * Редагування одного запису знань: назва, текст, тип, фокус і мітки.
 *
 * Мітки — парами «поле — значення»; новий фільтр не потребує нової форми
 * (`kb/schema.sql`, таблиця `knowledge_label`). Розмітка — готові кирпичики.
 *
 * @module web-admin-dev/src/pages/docs/KnowledgeEditor
 */

import { useState, type ReactElement } from "react";
import { Icon } from "@wwwuabot/shared";
import type { KnowledgeFull, KnowledgeInput, KnowledgeKind } from "../../shared/api/kb.api";
import labels from "./docs-labels.json";

/** Рядок форми: поле мітки й значення через кому. */
interface LabelRow {
  field: string;
  values: string;
}

function rowsOf(record: KnowledgeFull): LabelRow[] {
  return Object.entries(record.labels).map(([field, values]) => ({
    field,
    values: values.join(", "),
  }));
}

function toInput(
  title: string,
  body: string,
  kind: KnowledgeKind,
  focus: boolean,
  rows: readonly LabelRow[],
): KnowledgeInput {
  const map: Record<string, string[]> = {};
  for (const row of rows) {
    const field = row.field.trim();
    if (!field) continue;
    const values = row.values
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean);
    if (!values.length) continue;
    const bucket = (map[field] ??= []);
    for (const value of values) if (!bucket.includes(value)) bucket.push(value);
  }
  return { title: title.trim(), body, kind, focus: focus ? 1 : 0, labels: map };
}

export function KnowledgeEditor({
  record,
  saving,
  error,
  onSave,
  onRemove,
  onCancel,
}: {
  record: KnowledgeFull;
  saving: boolean;
  error: string;
  onSave: (input: KnowledgeInput) => void;
  /** Немає в нового запису: видаляти ще нічого. */
  onRemove?: () => void;
  onCancel: () => void;
}): ReactElement {
  const [title, setTitle] = useState(record.title);
  const [body, setBody] = useState(record.body);
  const [kind, setKind] = useState<KnowledgeKind>(record.kind);
  const [focus, setFocus] = useState(record.focus === 1);
  const [rows, setRows] = useState<LabelRow[]>(() => rowsOf(record));
  const [problem, setProblem] = useState("");
  const [askRemove, setAskRemove] = useState(false);

  const submit = (): void => {
    if (!title.trim()) {
      setProblem(labels.titleRequired);
      return;
    }
    setProblem("");
    onSave(toInput(title, body, kind, focus, rows));
  };

  return (
    <div>
      <div className="wb-field">
        <label className="wb-label" htmlFor="kb-title">
          {labels.titleField}
        </label>
        <input
          id="kb-title"
          type="text"
          className="wb-input"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
      </div>

      <div className="wb-field">
        <label className="wb-label" htmlFor="kb-kind-field">
          {labels.kindField}
        </label>
        <select
          id="kb-kind-field"
          className="wb-select"
          value={kind}
          onChange={(e) => setKind(e.target.value as KnowledgeKind)}
        >
          <option value="fact">{labels.kindFact}</option>
          <option value="plan">{labels.kindPlan}</option>
          <option value="process">{labels.kindProcess}</option>
        </select>
      </div>

      <div className="wb-switch-row wb-mb-3">
        <span className="wb-switch-text">
          <span className="wb-switch-label">{labels.focusField}</span>
        </span>
        <button
          type="button"
          className={focus ? "wb-switch wb-switch--on" : "wb-switch"}
          aria-pressed={focus}
          aria-label={labels.focusField}
          onClick={() => setFocus((current) => !current)}
        >
          <span className="wb-switch-knob" />
        </button>
      </div>

      <div className="wb-field">
        <label className="wb-label" htmlFor="kb-body">
          {labels.bodyField}
        </label>
        <textarea
          id="kb-body"
          className="wb-textarea"
          rows={8}
          value={body}
          onChange={(e) => setBody(e.target.value)}
        />
      </div>

      <div className="wb-field">
        <span className="wb-label">{labels.labelsField}</span>
        <p className="wb-field-hint">{labels.labelsHint}</p>
      </div>

      {rows.map((row, index) => (
        <div key={index}>
          <div className="wb-field">
            <label className="wb-label" htmlFor={`kb-label-field-${index}`}>
              {labels.labelField}
            </label>
            <input
              id={`kb-label-field-${index}`}
              type="text"
              className="wb-input"
              value={row.field}
              onChange={(e) =>
                setRows((current) =>
                  current.map((item, i) =>
                    i === index ? { ...item, field: e.target.value } : item,
                  ),
                )
              }
            />
          </div>
          <div className="wb-field">
            <label className="wb-label" htmlFor={`kb-label-values-${index}`}>
              {labels.labelValues}
            </label>
            <input
              id={`kb-label-values-${index}`}
              type="text"
              className="wb-input"
              value={row.values}
              onChange={(e) =>
                setRows((current) =>
                  current.map((item, i) =>
                    i === index ? { ...item, values: e.target.value } : item,
                  ),
                )
              }
            />
          </div>
        </div>
      ))}

      <div className="wb-page-actions wb-mb-3">
        <button
          type="button"
          className="wb-btn wb-btn-secondary"
          onClick={() => setRows((current) => [...current, { field: "", values: "" }])}
        >
          <Icon name="plus" size={16} />
          {labels.addField}
        </button>
      </div>

      {(problem || error) && (
        <p className="wb-text-red wb-mb-3">{problem || `${labels.saveFailed}: ${error}`}</p>
      )}

      <div className="wb-page-actions wb-mb-3">
        <button type="button" className="wb-btn wb-btn-primary" disabled={saving} onClick={submit}>
          {saving ? labels.saving : labels.save}
        </button>
        <button type="button" className="wb-btn wb-btn-secondary" onClick={onCancel}>
          {labels.cancel}
        </button>
      </div>

      {onRemove && (
        <div className="wb-page-actions">
          {askRemove ? (
            <>
              <button
                type="button"
                className="wb-btn wb-btn-danger"
                disabled={saving}
                onClick={onRemove}
              >
                {labels.removeAsk}
              </button>
              <button
                type="button"
                className="wb-btn wb-btn-secondary"
                onClick={() => setAskRemove(false)}
              >
                {labels.removeNo}
              </button>
            </>
          ) : (
            <button
              type="button"
              className="wb-btn wb-btn-danger"
              onClick={() => setAskRemove(true)}
            >
              {labels.remove}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
