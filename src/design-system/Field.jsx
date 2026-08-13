import { useId } from "react";

export function Field({ label, hint, error, children, fullSpan = false }) {
  const hintId = useId();
  const errorId = useId();
  return (
    <label className={`ds-field ${fullSpan ? "full-span" : ""}`}>
      <span className="ds-field-label">{label}</span>
      {children({ describedBy: [hint ? hintId : "", error ? errorId : ""].filter(Boolean).join(" ") || undefined, invalid: Boolean(error) })}
      {hint && <span className="ds-field-hint" id={hintId}>{hint}</span>}
      {error && <span className="ds-field-error" id={errorId}>{error}</span>}
    </label>
  );
}

export function TextField({ label, value, onChange, type = "text", required = false, hint, error, fullSpan = false, ...props }) {
  return (
    <Field label={label} hint={hint} error={error} fullSpan={fullSpan}>
      {({ describedBy, invalid }) => (
        <input aria-describedby={describedBy} aria-invalid={invalid || undefined} type={type} value={value} onChange={(event) => onChange(event.target.value)} required={required} {...props} />
      )}
    </Field>
  );
}

export function SelectField({ label, value, onChange, options, includeBlank = false, required = false, hint, error, fullSpan = false }) {
  return (
    <Field label={label} hint={hint} error={error} fullSpan={fullSpan}>
      {({ describedBy, invalid }) => (
        <select aria-describedby={describedBy} aria-invalid={invalid || undefined} value={value} onChange={(event) => onChange(event.target.value)} required={required}>
          {includeBlank && <option value="">None</option>}
          {options.map(([optionValue, optionLabel]) => <option key={optionValue} value={optionValue}>{optionLabel}</option>)}
        </select>
      )}
    </Field>
  );
}

export function TextAreaField({ label, value, onChange, required = false, hint, error, fullSpan = true }) {
  return (
    <Field label={label} hint={hint} error={error} fullSpan={fullSpan}>
      {({ describedBy, invalid }) => (
        <textarea aria-describedby={describedBy} aria-invalid={invalid || undefined} value={value} onChange={(event) => onChange(event.target.value)} required={required} />
      )}
    </Field>
  );
}
